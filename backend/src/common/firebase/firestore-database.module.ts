import { DynamicModule, Global, Logger, Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import * as entities from '../../database/entities';
import { PlatformSetting } from '../../database/entities/platform-setting.entity';
import { getFirestoreClient } from './firebase-admin.util';
import { FirestoreDataSource } from './firestore-orm';

const ALL_ENTITIES = Object.values(entities).filter(
  (exp): exp is new (...args: any[]) => any =>
    typeof exp === 'function' && Boolean((exp as any).prototype),
);

@Global()
@Module({})
export class FirestoreDatabaseModule implements OnModuleInit {
  private readonly logger = new Logger(FirestoreDatabaseModule.name);

  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    try {
      const repo = this.dataSource.getRepository(PlatformSetting);
      const existing = await repo.findOne({ where: { key: 'global' } });
      if (!existing) {
        await repo.save(repo.create({ key: 'global' }));
      }
    } catch (err) {
      this.logger.warn(
        `PlatformSetting default initialization skipped: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  static forRoot(): DynamicModule {
    const dataSourceProvider = {
      provide: DataSource,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const logger = new Logger(FirestoreDatabaseModule.name);
        const firestore = getFirestoreClient(configService, logger);
        if (!firestore) {
          throw new Error(
            'Cloud Firestore is required as the primary database. Set FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_BASE64, or FIRESTORE_EMULATOR_HOST in backend/.env.',
          );
        }
        logger.log('Connected primary database backend to Cloud Firestore (no PostgreSQL or Docker required).');
        return new FirestoreDataSource(() => firestore);
      },
    };

    const entityManagerProvider = {
      provide: EntityManager,
      inject: [DataSource],
      useFactory: (ds: FirestoreDataSource) => ds.manager,
    };

    const repoProviders = ALL_ENTITIES.map((entity) => ({
      provide: getRepositoryToken(entity),
      inject: [DataSource],
      useFactory: (ds: FirestoreDataSource) => ds.getRepository(entity),
    }));

    return {
      module: FirestoreDatabaseModule,
      imports: [ConfigModule],
      providers: [dataSourceProvider, entityManagerProvider, ...repoProviders],
      exports: [DataSource, entityManagerProvider, ...repoProviders],
    };
  }
}
