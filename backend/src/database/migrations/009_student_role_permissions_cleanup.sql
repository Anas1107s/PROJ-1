-- Align STUDENT default RBAC permissions with least-privilege Student specification:
-- Students cannot create classrooms or upload/delete classroom course materials;
-- submission file uploads remain authorized via assignments.submit.
DELETE FROM role_permissions rp
USING roles r, permissions p
WHERE rp."roleId" = r.id
  AND rp."permissionId" = p.id
  AND rp."institutionId" IS NULL
  AND r.code = 'STUDENT'
  AND p.code IN ('classrooms.create', 'materials.upload', 'materials.delete');
