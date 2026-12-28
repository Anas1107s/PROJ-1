/**
 * Standalone Demonstration Seed Script (NOT imported by application runtime).
 * Seeds directly into Cloud Firestore (no PostgreSQL/Docker required).
 * Run manually only in local/dev evaluation: npx ts-node src/database/seed.ts
 */
import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { encryptClassCode, generateClassCode12, hashClassCode } from '../common/config/class-code.util';
import { ConfigService } from '@nestjs/config';
import { getFirestoreClient } from '../common/firebase/firebase-admin.util';
import { FirestoreDataSource } from '../common/firebase/firestore-orm';
import { Institution } from './entities/institution.entity';
import { User } from './entities/user.entity';
import { UserRole, RoleName } from './entities/user-role.entity';
import { Course } from './entities/course.entity';
import { Enrollment, EnrollmentRole } from './entities/enrollment.entity';
import { Topic } from './entities/topic.entity';
import { Announcement, PostStatus } from './entities/announcement.entity';
import { Assignment, AssignmentStatus, AssignmentType } from './entities/assignment.entity';

dotenv.config();

async function runSeed() {
  const configService = new ConfigService(process.env);
  const firestore = getFirestoreClient(configService);
  if (!firestore) {
    throw new Error(
      'Cloud Firestore is not configured. Set FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_BASE64, or FIRESTORE_EMULATOR_HOST in backend/.env.',
    );
  }
  const dataSource = new FirestoreDataSource(() => firestore);

  const instRepo = dataSource.getRepository(Institution);
  const userRepo = dataSource.getRepository(User);
  const roleRepo = dataSource.getRepository(UserRole);
  const courseRepo = dataSource.getRepository(Course);
  const enrollRepo = dataSource.getRepository(Enrollment);
  const topicRepo = dataSource.getRepository(Topic);
  const annRepo = dataSource.getRepository(Announcement);
  const assignRepo = dataSource.getRepository(Assignment);

  let inst = await instRepo.findOne({ where: { slug: 'demo-academy' } });
  if (!inst) {
    inst = await instRepo.save(
      instRepo.create({
        name: 'Demo Academy (Seed)',
        slug: 'demo-academy',
        settings: { allowSelfRegistration: true, maxFileSizeBytes: 104857600 },
      }),
    );
  }

  const demoPasswordHash = await argon2.hash(
    process.env.DEMO_SEED_PASSWORD || 'DemoPass!2026#Safe',
    { type: argon2.argon2id },
  );

  const ensureUser = async (email: string, displayName: string, role: RoleName) => {
    let u = await userRepo.findOne({ where: { email } });
    if (!u) {
      u = await userRepo.save(
        userRepo.create({
          institutionId: inst!.id,
          email,
          passwordHash: demoPasswordHash,
          displayName,
          isActive: true,
          isVerified: true,
        }),
      );
      await roleRepo.save(
        roleRepo.create({ userId: u.id, institutionId: inst!.id, roleName: role }),
      );
    }
    return u;
  };

  await ensureUser('admin@demo.edu', 'Demo Administrator', RoleName.ADMIN);
  const teacher = await ensureUser('teacher@demo.edu', 'Prof. Elena Vance', RoleName.TEACHER);
  const student = await ensureUser('student@demo.edu', 'Aarav Patel', RoleName.STUDENT);
  await ensureUser('guardian@demo.edu', 'Priya Patel (Guardian)', RoleName.GUARDIAN);

  const existingCourses = await courseRepo.find({ where: { institutionId: inst.id } });
  let course = existingCourses.find((c) => c.name === 'Computer Science Foundations') || null;
  if (!course) {
    const demoId = crypto.randomUUID();
    const demoCode = generateClassCode12();
    course = await courseRepo.save(
      courseRepo.create({
        id: demoId,
        institutionId: inst.id,
        ownerId: teacher.id,
        name: 'Computer Science Foundations',
        section: 'Section A',
        subject: 'Computer Science',
        room: 'Lab 204',
        description: 'Demo seeded course for local evaluation.',
        classCode: null,
        classCodeHash: hashClassCode(demoCode),
        classCodeEncrypted: encryptClassCode(demoCode, demoId),
      }),
    );
    console.log(`Seeded course "${course.name}" with 12-char protected class code: ${demoCode}`);
    await enrollRepo.save(enrollRepo.create({ courseId: course.id, userId: teacher.id, role: EnrollmentRole.TEACHER }));
    await enrollRepo.save(enrollRepo.create({ courseId: course.id, userId: student.id, role: EnrollmentRole.STUDENT }));

    const topic = await topicRepo.save(topicRepo.create({ courseId: course.id, name: 'Week 1: Algorithms', position: 1 }));
    await annRepo.save(
      annRepo.create({
        courseId: course.id,
        authorId: teacher.id,
        content: 'Welcome to Computer Science Foundations! Review the syllabus under Classwork.',
        status: PostStatus.PUBLISHED,
        isPinned: true,
        publishedAt: new Date(),
      }),
    );
    await assignRepo.save(
      assignRepo.create({
        courseId: course.id,
        topicId: topic.id,
        createdBy: teacher.id,
        type: AssignmentType.ASSIGNMENT,
        title: 'Algorithm Analysis Worksheet',
        instructions: 'Compare O(n log n) and O(n^2) sorting approaches.',
        points: 100,
        dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        status: AssignmentStatus.PUBLISHED,
        publishedAt: new Date(),
      }),
    );
  }

  console.log('Seed completed in Cloud Firestore for demo-academy (admin/teacher/student/guardian).');
  await dataSource.destroy();
}

runSeed().catch((err) => {
  console.error(err);
  process.exit(1);
});
