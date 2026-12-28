import { MigrationInterface, QueryRunner } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';

const ADDITIONAL_SQL_FILES = [
  '002_enhancements_timetable_extensions.sql',
  '003_rls_and_institutional_features.sql',
  '004_linked_exam_id.sql',
  '005_rbac_permissions.sql',
  '006_super_admin_platform.sql',
  '007_school_admin_policies.sql',
  '008_teacher_classroom_settings.sql',
  '009_student_role_permissions_cleanup.sql',
  '010_integration_hardening_and_audit_immutability.sql',
  '011_email_otp_challenges.sql',
];

export class AdditionalSchemas1700000000001 implements MigrationInterface {
  name = 'AdditionalSchemas1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const file of ADDITIONAL_SQL_FILES) {
      const sqlPath = path.join(__dirname, file);
      if (fs.existsSync(sqlPath)) {
        const sql = fs.readFileSync(sqlPath, 'utf8');
        await queryRunner.query(sql);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events;
      DROP FUNCTION IF EXISTS prevent_audit_event_mutation();
      DROP TABLE IF EXISTS email_otp_challenges, school_announcements, subjects,
        platform_settings, role_permissions, permissions, roles CASCADE;
    `);
  }
}
