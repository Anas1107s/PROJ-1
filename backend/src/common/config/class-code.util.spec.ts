import { describe, expect, it } from 'vitest';
import {
  CLASS_CODE_LENGTH,
  decryptClassCode,
  encryptClassCode,
  generateClassCode12,
  hashClassCode,
} from './class-code.util';

describe('Protected 12-character Class Codes', () => {
  it('generates 12-character mixed letter+number codes with zero duplicates across 200 samples', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const code = generateClassCode12();
      expect(code).toHaveLength(CLASS_CODE_LENGTH);
      expect(code).toMatch(/^[A-Z0-9]{12}$/);
      expect(code).toMatch(/[A-Z]/);
      expect(code).toMatch(/[0-9]/);
      expect(seen.has(code)).toBe(false);
      seen.add(code);
    }
  });

  it('protects class codes at rest with HMAC-SHA256 hash and AES-256-GCM bound to courseId', () => {
    const code = generateClassCode12();
    const courseId = '11111111-1111-4111-8111-111111111111';
    const otherCourseId = '22222222-2222-4222-8222-222222222222';

    const hash = hashClassCode(code);
    const hashLower = hashClassCode(` ${code.toLowerCase()} `);
    expect(hash).toHaveLength(64);
    expect(hash).toBe(hashLower);
    expect(hash).not.toContain(code);

    const encrypted = encryptClassCode(code, courseId);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain(code);

    // Decrypt succeeds only for the matching courseId (AAD integrity)
    expect(decryptClassCode(encrypted, courseId)).toBe(code);
    expect(decryptClassCode(encrypted, otherCourseId)).toBeNull();
  });

  it('produces distinct ciphertexts on repeated encryption of the same code', () => {
    const code = generateClassCode12();
    const encA = encryptClassCode(code, 'course-a');
    const encB = encryptClassCode(code, 'course-a');
    expect(encA).not.toBe(encB);
    expect(decryptClassCode(encA, 'course-a')).toBe(code);
    expect(decryptClassCode(encB, 'course-a')).toBe(code);
  });
});
