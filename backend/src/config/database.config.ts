import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import * as fs from 'fs';
import { join } from 'path';

export const resolvePostgresSslConfig = (
  nodeEnv?: string,
  dbSsl?: string,
  caLiteral?: string,
  caPath?: string,
) => {
  const enableSsl = nodeEnv === 'production' || dbSsl === 'true';
  if (!enableSsl) return false;
  const resolvedCa =
    caLiteral?.replace(/\\n/g, '\n') ||
    (caPath && fs.existsSync(caPath) ? fs.readFileSync(caPath, 'utf8') : undefined);
  return {
    rejectUnauthorized: true,
    ...(resolvedCa ? { ca: resolvedCa } : {}),
  };
};

export const getDatabaseConfig = (config: ConfigService): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: config.get<string>('DB_HOST', 'localhost'),
  port: config.get<number>('DB_PORT', 5432),
  username: config.get<string>('DB_USERNAME'),
  password: config.get<string>('DB_PASSWORD'),
  database: config.get<string>('DB_NAME'),
  entities: [join(__dirname, '../**/*.entity{.ts,.js}')],
  migrations: [join(__dirname, '../database/migrations/*{.ts,.js}')],
  synchronize: config.get<string>('NODE_ENV') === 'development' &&
               config.get<string>('DB_SYNCHRONIZE') === 'true',
  logging: config.get<string>('DB_LOGGING') === 'true',
  ssl: resolvePostgresSslConfig(
    config.get<string>('NODE_ENV'),
    config.get<string>('DB_SSL'),
    config.get<string>('DB_SSL_CA'),
    config.get<string>('DB_SSL_CA_PATH'),
  ),
  extra: {
    // Connection pool settings
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  },
});
