import { MigrationInterface, QueryRunner } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const sqlPath = path.join(__dirname, '001_initial_schema.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    await queryRunner.query(sql);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_audit_no_update ON audit_events;
      DROP FUNCTION IF EXISTS prevent_audit_mutation();
      DROP TABLE IF EXISTS classwork_bookmarks, integration_connections, audit_events,
        guardian_relationships, fcm_tokens, notification_settings, notifications,
        attendance_records, attendance_sessions, exam_answers, exam_attempts,
        exam_questions, exams, question_options, questions, comment_bank_entries,
        rubric_scores, rubric_levels, rubric_criteria, rubrics, grading_categories,
        grade_history, grades, comments, submission_attachments, submission_versions,
        submissions, assignment_students, assignment_attachments, assignments,
        announcement_attachments, announcements, file_objects, topics, invitations,
        enrollments, courses, password_reset_tokens, mfa_credentials, sessions,
        user_roles, users, academic_terms, departments, institutions CASCADE;
    `);
  }
}
