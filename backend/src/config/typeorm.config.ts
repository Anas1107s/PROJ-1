import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { join } from 'path';
import { resolvePostgresSslConfig } from './database.config';

dotenv.config();

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'smartclass_app',
  password: process.env.DB_PASSWORD || 'smartclass_secret',
  database: process.env.DB_NAME || 'smartclass_db',
  entities: [join(__dirname, '../database/entities/*.entity{.ts,.js}')],
  migrations: [join(__dirname, '../database/migrations/*{.ts,.js}')],
  synchronize: false,
  ssl: resolvePostgresSslConfig(
    process.env.NODE_ENV,
    process.env.DB_SSL,
    process.env.DB_SSL_CA,
    process.env.DB_SSL_CA_PATH,
  ),
});
