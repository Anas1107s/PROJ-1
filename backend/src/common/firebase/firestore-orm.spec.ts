import { Test } from '@nestjs/testing';
import { DataSource, IsNull, In } from 'typeorm';
import { AppModule } from '../../app.module';
import * as firebaseAdminUtil from './firebase-admin.util';
import { FirestoreDataSource } from './firestore-orm';
import { PlatformSetting } from '../../database/entities/platform-setting.entity';
import { RbacRole } from '../../database/entities/rbac.entity';
import { Institution } from '../../database/entities/institution.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole, RoleName } from '../../database/entities/user-role.entity';
import { MfaCredential, MfaType } from '../../database/entities/mfa-credential.entity';
import { Session } from '../../database/entities/session.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { EmailOtpChallenge } from '../../database/entities/email-otp-challenge.entity';
import { EmailOtpPurpose } from '../../modules/auth/dto/auth.dto';

function createInMemoryFirestoreMock() {
  const store = new Map<string, Record<string, any>>();

  const makeDocRef = (docPath: string): any => ({
    set: async (data: Record<string, any>, opts?: { merge?: boolean }) => {
      if (opts?.merge && store.has(docPath)) {
        store.set(docPath, { ...store.get(docPath), ...data });
      } else {
        store.set(docPath, { ...data });
      }
    },
    get: async () => ({
      exists: store.has(docPath),
      data: () => store.get(docPath),
    }),
    delete: async () => {
      store.delete(docPath);
    },
    collection: (sub: string) => makeCollectionRef(`${docPath}/${sub}`),
  });

  const makeCollectionRef = (colPath: string): any => ({
    doc: (id: string) => makeDocRef(`${colPath}/${id}`),
    get: async () => {
      const prefix = `${colPath}/`;
      const docs = Array.from(store.entries())
        .filter(([k]) => {
          if (!k.startsWith(prefix)) return false;
          const rest = k.slice(prefix.length);
          return !rest.includes('/');
        })
        .map(([, val]) => ({ data: () => val }));
      return { size: docs.length, docs };
    },
  });

  const firestore: any = {
    collection: (name: string) => makeCollectionRef(name),
  };

  return { firestore, store };
}

describe('FirestoreDataSource & FirestoreRepository (No-Docker / Firestore-Only DB)', () => {
  it('persists users, hidden passwordHash, Buffer MFA secrets, sessions, and OTP challenges in Cloud Firestore', async () => {
    const { firestore, store } = createInMemoryFirestoreMock();
    const ds = new FirestoreDataSource(() => firestore);

    const instRepo = ds.getRepository(Institution);
    const userRepo = ds.getRepository(User);
    const roleRepo = ds.getRepository(UserRole);
    const mfaRepo = ds.getRepository(MfaCredential);
    const sessionRepo = ds.getRepository(Session);
    const otpRepo = ds.getRepository(EmailOtpChallenge);

    const inst = await ds.transaction(async (manager) => {
      const createdInst = await manager.save(
        manager.create(Institution, { name: 'Cloud Academy', slug: 'cloud-academy' }),
      );
      const user = await manager.save(
        manager.create(User, {
          institutionId: createdInst.id,
          email: 'alice@cloud.edu',
          passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$hashvalue',
          displayName: 'Alice Cloud',
          isActive: true,
          isVerified: true,
        }),
      );
      await manager.save(
        manager.create(UserRole, {
          userId: user.id,
          institutionId: createdInst.id,
          roleName: RoleName.TEACHER,
        }),
      );
      return createdInst;
    });

    expect(store.has(`smartclass_db/institutions/rows/${inst.id}`)).toBe(true);

    // passwordHash is hidden by default on findOne/find, but selectable via addSelect
    const publicUser = await userRepo.findOne({
      where: { email: 'alice@cloud.edu' },
      relations: { userRoles: true },
    });
    expect(publicUser).not.toBeNull();
    expect(publicUser!.passwordHash).toBeUndefined();
    expect(publicUser!.userRoles).toHaveLength(1);
    expect(publicUser!.userRoles[0].roleName).toBe(RoleName.TEACHER);

    const authUser = await userRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email: 'alice@cloud.edu' })
      .getOne();
    expect(authUser!.passwordHash).toBe('$argon2id$v=19$m=65536,t=3,p=4$hashvalue');

    // Buffer bytea MFA secret round-trips cleanly
    const cipherBlob = Buffer.from('0123456789abcdef', 'utf8');
    await mfaRepo.save(
      mfaRepo.create({ userId: publicUser!.id, type: MfaType.TOTP, secret: cipherBlob, isActive: true }),
    );
    const loadedMfa = await mfaRepo.findOne({ where: { userId: publicUser!.id, isActive: true } });
    expect(Buffer.isBuffer(loadedMfa!.secret)).toBe(true);
    expect(loadedMfa!.secret.equals(cipherBlob)).toBe(true);

    // Sessions with IsNull() & update()
    const sess = await sessionRepo.save(
      sessionRepo.create({
        userId: publicUser!.id,
        tokenHash: 'sha256-refresh-hash',
        expiresAt: new Date(Date.now() + 60_000),
      }),
    );
    expect(await sessionRepo.count({ where: { userId: publicUser!.id, revokedAt: IsNull() } })).toBe(1);
    await sessionRepo.update({ id: sess.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    expect(await sessionRepo.count({ where: { userId: publicUser!.id, revokedAt: IsNull() } })).toBe(0);

    // Email OTP challenges stored in Firestore
    const otpRow = await otpRepo.save(
      otpRepo.create({
        email: 'alice@cloud.edu',
        purpose: EmailOtpPurpose.REGISTER,
        otpHash: 'hashed-otp',
        expiresAt: new Date(Date.now() + 300_000),
      }),
    );
    const foundOtp = await otpRepo.findOne({
      where: { email: 'alice@cloud.edu', purpose: EmailOtpPurpose.REGISTER, usedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
    expect(foundOtp?.id).toBe(otpRow.id);
    expect(await instRepo.count()).toBe(1);
    expect(await roleRepo.count()).toBe(1);
  });

  it('supports QueryBuilder ILIKE, groupBy COUNT, and ad-hoc innerJoin on Firestore collections', async () => {
    const { firestore } = createInMemoryFirestoreMock();
    const ds = new FirestoreDataSource(() => firestore);

    const courseRepo = ds.getRepository(Course);
    const enrollRepo = ds.getRepository(Enrollment);

    const c1 = await courseRepo.save(
      courseRepo.create({ institutionId: 'inst-1', ownerId: 't-1', name: 'Algorithms 101', classCode: 'ALG101' }),
    );
    const c2 = await courseRepo.save(
      courseRepo.create({ institutionId: 'inst-1', ownerId: 't-1', name: 'Databases 201', classCode: 'DB201' }),
    );
    await enrollRepo.save([
      enrollRepo.create({ courseId: c1.id, userId: 't-1', role: EnrollmentRole.TEACHER }),
      enrollRepo.create({ courseId: c1.id, userId: 's-1', role: EnrollmentRole.STUDENT }),
      enrollRepo.create({ courseId: c1.id, userId: 's-2', role: EnrollmentRole.STUDENT }),
      enrollRepo.create({ courseId: c2.id, userId: 's-1', role: EnrollmentRole.STUDENT }),
    ]);

    const searched = await courseRepo
      .createQueryBuilder('c')
      .where('c.id IN (:...ids)', { ids: [c1.id, c2.id] })
      .andWhere('(c.name ILIKE :q OR c.subject ILIKE :q)', { q: '%algo%' })
      .getMany();
    expect(searched.map((c) => c.classCode)).toEqual(['ALG101']);

    const counts = await enrollRepo
      .createQueryBuilder('en')
      .select('en.courseId', 'courseId')
      .addSelect('COUNT(*)', 'cnt')
      .where('en.courseId IN (:...courseIds)', { courseIds: [c1.id, c2.id] })
      .andWhere('en.role = :studentRole', { studentRole: EnrollmentRole.STUDENT })
      .groupBy('en.courseId')
      .getRawMany<{ courseId: string; cnt: string }>();
    const map = new Map(counts.map((r) => [r.courseId, Number(r.cnt)]));
    expect(map.get(c1.id)).toBe(2);
    expect(map.get(c2.id)).toBe(1);

    const shared = await enrollRepo
      .createQueryBuilder('te')
      .innerJoin(Enrollment, 'se', 'se.courseId = te.courseId AND se.userId = :studentId', { studentId: 's-1' })
      .where('te.userId = :teacherId', { teacherId: 't-1' })
      .andWhere('te.role IN (:...roles)', { roles: [EnrollmentRole.TEACHER, EnrollmentRole.CO_TEACHER] })
      .getOne();
    expect(shared?.courseId).toBe(c1.id);

    const byIn = await enrollRepo.find({ where: { courseId: In([c2.id]), role: EnrollmentRole.STUDENT } });
    expect(byIn).toHaveLength(1);
  });

  it('bootstraps full NestJS AppModule using FirestoreDatabaseModule without PostgreSQL or Docker', async () => {
    const { firestore } = createInMemoryFirestoreMock();
    const spy = jest.spyOn(firebaseAdminUtil, 'getFirestoreClient').mockReturnValue(firestore);
    try {
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      await moduleRef.init();
      const ds = moduleRef.get(DataSource);
      expect(ds).toBeInstanceOf(FirestoreDataSource);
      const settings = await ds.getRepository(PlatformSetting).findOne({ where: { key: 'global' } });
      expect(settings?.key).toBe('global');
      const roles = await ds.getRepository(RbacRole).find();
      expect(roles.length).toBeGreaterThanOrEqual(5);
      await moduleRef.close();
    } finally {
      spy.mockRestore();
    }
  });
});
