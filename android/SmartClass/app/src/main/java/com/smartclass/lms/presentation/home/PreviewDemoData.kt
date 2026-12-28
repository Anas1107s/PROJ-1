package com.smartclass.lms.presentation.home

import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.local.StoredAccountSession
import java.time.Instant
import java.time.temporal.ChronoUnit

/**
 * TEMP TEST PREVIEW — self-contained mock data for the debug-only
 * "Continue without login (Test)" button. Safe to delete when done testing.
 */
object PreviewDemoData {
    private const val PREVIEW_PREFIX = "preview_"
    private const val PREVIEW_INST = "preview-inst"

    fun isPreviewSession(session: StoredAccountSession?): Boolean =
        session?.userId?.startsWith(PREVIEW_PREFIX) == true

    fun buildSession(role: String): StoredAccountSession {
        val code = role.trim().uppercase()
        val (name, email) = when (code) {
            "ADMIN" -> "Deva Admin" to "admin@smartclass.test"
            "TEACHER" -> "Priya Nair" to "priya@smartclass.test"
            "GUARDIAN" -> "Rajesh Sharma" to "rajesh@smartclass.test"
            else -> "Aarav Sharma" to "aarav@smartclass.test"
        }
        return StoredAccountSession(
            userId = "${PREVIEW_PREFIX}${code.lowercase()}",
            email = email,
            displayName = name,
            institutionId = PREVIEW_INST,
            roles = listOf(code),
            accessToken = "",
            refreshToken = "",
            sessionId = "${PREVIEW_PREFIX}session"
        )
    }

    private fun isoInDays(days: Long, hourOffset: Long = 0): String =
        Instant.now().plus(days, ChronoUnit.DAYS).plus(hourOffset, ChronoUnit.HOURS).toString()

    val studentCourses = listOf(
        CourseDto(
            id = "prev-c1",
            institutionId = PREVIEW_INST,
            ownerId = "prev-t1",
            ownerName = "Ms. Priya Nair",
            name = "Algebra I",
            section = "Grade 10 - A",
            subject = "Mathematics",
            room = "Rm 204",
            classCode = "A7K9M2X4P8Q3",
            myRole = "STUDENT",
            studentCount = 28
        ),
        CourseDto(
            id = "prev-c2",
            institutionId = PREVIEW_INST,
            ownerId = "prev-t2",
            ownerName = "Mr. Arjun Rao",
            name = "Physics 101",
            section = "Grade 10 - A",
            subject = "Physics",
            room = "Lab 3",
            classCode = "P4R8N6T2W9M5",
            myRole = "STUDENT",
            studentCount = 28
        )
    )

    val teacherCourses = listOf(
        CourseDto(
            id = "prev-c1",
            institutionId = PREVIEW_INST,
            ownerId = "preview_teacher",
            ownerName = "Priya Nair",
            name = "Algebra I",
            section = "Grade 10 - A",
            subject = "Mathematics",
            room = "Rm 204",
            classCode = "A7K9M2X4P8Q3",
            myRole = "TEACHER",
            studentCount = 28
        ),
        CourseDto(
            id = "prev-c3",
            institutionId = PREVIEW_INST,
            ownerId = "preview_teacher",
            ownerName = "Priya Nair",
            name = "Geometry II",
            section = "Grade 11 - B",
            subject = "Mathematics",
            room = "Rm 206",
            classCode = "G3H7J5K2M8N4",
            myRole = "TEACHER",
            studentCount = 30
        )
    )

    private val sampleAssignments = listOf(
        AssignmentDto(
            id = "prev-a1",
            courseId = "prev-c1",
            type = "ASSIGNMENT",
            title = "Quadratic Equations Set",
            dueAt = isoInDays(1),
            points = 20.0
        ),
        AssignmentDto(
            id = "prev-a2",
            courseId = "prev-c2",
            type = "ASSIGNMENT",
            title = "Lab Report 4",
            dueAt = isoInDays(-1),
            points = 25.0,
            mySubmissionStatus = "MISSING"
        ),
        AssignmentDto(
            id = "prev-a3",
            courseId = "prev-c1",
            type = "ASSIGNMENT",
            title = "Linear Graphs Practice",
            dueAt = isoInDays(3),
            points = 15.0
        )
    )

    val studentDashboard = StudentDashboardDto(
        classes = studentCourses,
        subjects = listOf("Mathematics", "Physics"),
        upcomingClasses = listOf(
            TeacherUpcomingClassDto("prev-tt1", "prev-c2", "Physics 101", 1, "10:00", "11:00", "Lab 3", "Physics")
        ),
        upcomingAssignments = listOf(sampleAssignments[0], sampleAssignments[2]),
        missingAssignments = listOf(sampleAssignments[1]),
        pendingSubmissions = listOf(
            StudentPendingSubmissionDto("ps1", "prev-a1", "Quadratic Equations Set", "prev-c1", "Algebra I", "ASSIGNED", isoInDays(1)),
            StudentPendingSubmissionDto("ps2", "prev-a2", "Lab Report 4", "prev-c2", "Physics 101", "MISSING", isoInDays(-1)),
            StudentPendingSubmissionDto("ps3", "prev-a3", "Linear Graphs Practice", "prev-c1", "Algebra I", "ASSIGNED", isoInDays(3))
        ),
        recentGrades = listOf(
            StudentGradePreviewDto("prev-g1", "Geometry Quiz", "prev-c1", "Algebra I", 18.0, 20.0, isoInDays(-2))
        ),
        upcomingExams = listOf(
            ExamDto("prev-e1", "prev-c1", "Calculus Midterm", "Bring scientific calculator", 90, isoInDays(2, 2), isoInDays(2, 3), "SCHEDULED"),
            ExamDto("prev-e2", "prev-c2", "Physics Unit Test", "Chapters 4-6", 60, isoInDays(6, 1), isoInDays(6, 2), "SCHEDULED")
        ),
        attendanceOverview = StudentAttendanceOverviewDto(32, 30, 2, 93.8),
        academicProgress = StudentAcademicProgressDto(78.0, 88.5),
        unreadNotifications = 2
    )

    val teacherDashboard = TeacherDashboardDto(
        classes = teacherCourses,
        totalAssignedStudents = 58,
        pendingReviewCount = 7,
        submissionsToGrade = listOf(
            SubmissionQueueItemDto("sq1", "prev-a1", "Quadratic Quiz", "prev-c1", "Aarav Sharma", "TO_REVIEW", isoInDays(-1)),
            SubmissionQueueItemDto("sq2", "prev-a3", "Essay Draft", "prev-c3", "Diya Nair", "SUBMITTED", isoInDays(-1))
        ),
        upcomingDeadlines = listOf(sampleAssignments[0], sampleAssignments[2]),
        upcomingClasses = listOf(
            TeacherUpcomingClassDto("prev-tt2", "prev-c1", "Algebra I", 1, "09:00", "10:00", "Rm 204", "Mathematics")
        ),
        attendanceOverview = TeacherAttendanceSummaryDto(24, 672, 93.2),
        studentPerformanceOverview = TeacherPerfSummaryDto(148, 82.4),
        assignmentCompletion = listOf(
            TeacherAssignmentCompletionDto("prev-a1", "prev-c1", "Algebra I", "Quadratic Quiz", isoInDays(1), 28, 26, 22, 2, 2, 92.9),
            TeacherAssignmentCompletionDto("prev-a2", "prev-c3", "Geometry II", "Circle Theorems Sheet", isoInDays(3), 30, 21, 14, 9, 4, 70.0)
        ),
        studentDetails = listOf(
            TeacherStudentDetailDto("st1", "Aarav Sharma", "aarav@smartclass.test", listOf("Algebra I"), 10, 9, 0, 90.0, 96.0, 92.0),
            TeacherStudentDetailDto("st2", "Diya Nair", "diya@smartclass.test", listOf("Algebra I", "Geometry II"), 10, 8, 1, 80.0, 91.0, 84.0),
            TeacherStudentDetailDto("st3", "Kabir Mehta", "kabir@smartclass.test", listOf("Geometry II"), 10, 10, 0, 100.0, 98.0, 95.0)
        )
    )

    val guardianDashboard = GuardianDashboardDto(
        linkedChildren = listOf(
            GuardianLinkedChildCardDto("st1", "Aarav Sharma", "aarav@smartclass.test", null, 94.0, 87.5, 87.5, 1, 2),
            GuardianLinkedChildCardDto("st2", "Diya Sharma", "diya@smartclass.test", null, 96.0, 91.0, 95.0, 0, 1)
        ),
        selectedChildOverview = GuardianChildOverviewDto(
            student = AuthUserDto("st1", "aarav@smartclass.test", "Aarav Sharma", null, PREVIEW_INST, listOf("STUDENT")),
            attendance = GuardianAttendanceOverviewDto(32, 29, 1, 2, 0, 93.8),
            academics = GuardianAcademicsOverviewDto(
                totalAssignments = 16,
                completedCount = 14,
                missingCount = 1,
                completionRatePercent = 87.5,
                averageScorePercent = 87.5,
                upcomingAssignments = listOf(
                    GuardianAssignmentItemDto("ga1", "prev-a1", "prev-c1", "Algebra I", "Quadratic Equations Set", isoInDays(1), 20.0),
                    GuardianAssignmentItemDto("ga2", "prev-a3", "prev-c1", "Algebra I", "Linear Graphs Practice", isoInDays(3), 15.0)
                ),
                missingWork = listOf(
                    GuardianAssignmentItemDto("gm1", "prev-a2", "prev-c2", "Physics 101", "Lab Report 4", isoInDays(-1), 25.0)
                )
            ),
            exams = GuardianExamsOverviewDto(
                upcomingExams = listOf(
                    GuardianExamScheduleDto("prev-e1", "prev-c1", "Algebra I", "Calculus Midterm", isoInDays(2, 2), isoInDays(2, 3), 90, "SCHEDULED"),
                    GuardianExamScheduleDto("prev-e2", "prev-c2", "Physics 101", "Physics Unit Test", isoInDays(6, 1), isoInDays(6, 2), 60, "SCHEDULED")
                )
            ),
            teacherFeedback = listOf(
                GuardianFeedbackDto("Quadratic Quiz", "Algebra I", "Ms. Priya Nair", "Great improvement in problem solving and clear steps!", isoInDays(-1))
            )
        )
    )

    val adminDashboard = AdminDashboardDto(
        totalUsers = 482,
        activeUsers = 476,
        suspendedUsers = 6,
        pendingTeacherApprovals = 2,
        totalStudents = 420,
        totalTeachers = 38,
        totalParents = 295,
        totalCourses = 26,
        activeCourses = 24,
        totalDepartments = 6,
        attendanceOverview = AdminAttendanceOverviewDto(140, 5420, 5062, 358, 93.4),
        assignmentCompletion = AdminAssignmentCompletionDto(86, 2410, 2150, 14, 89.2),
        examPerformance = AdminExamPerfDto(18, 1240, 1210, 79.8),
        financialSummary = FinancialSummaryDto(
            totalCollected = 184500.0,
            totalPending = 14100.0,
            totalOverdue = 4100.0,
            totalPayroll = 94200.0,
            totalExpenses = 18200.0,
            netBalance = 72100.0,
            recordsCount = 148,
            currency = "INR",
            byGroup = mapOf(
                "TEACHER" to FinancialGroupSummaryDto(0.0, 4200.0, 0.0, 62000.0, 0.0, -62000.0, 38, "INR"),
                "STUDENT" to FinancialGroupSummaryDto(184500.0, 9900.0, 4100.0, 0.0, 0.0, 184500.0, 84, "INR"),
                "OFFICE_STAFF" to FinancialGroupSummaryDto(0.0, 0.0, 0.0, 32200.0, 0.0, -32200.0, 14, "INR"),
                "INSTITUTION_MANAGEMENT" to FinancialGroupSummaryDto(0.0, 0.0, 0.0, 0.0, 18200.0, -18200.0, 12, "INR")
            )
        ),
        recentActivities = listOf(
            AuditEventDto("ae1", "admin@smartclass.test", "USER_APPROVED", "user", isoInDays(0)),
            AuditEventDto("ae2", "admin@smartclass.test", "FINANCIAL_RECORD_CREATED", "financial_record", isoInDays(-1)),
            AuditEventDto("ae3", "priya@smartclass.test", "ASSIGNMENT_PUBLISHED", "assignment", isoInDays(-1))
        )
    )

    fun permissionsForRole(role: DashboardRole): Set<String> = when (role) {
        DashboardRole.STUDENT -> setOf(
            "classrooms.view",
            "classrooms.join",
            "assignments.view",
            "assignments.submit",
            "materials.view",
            "grades.view.own",
            "attendance.view.own",
            "academics.view",
            "exams.attempt",
            "messages.post",
            "messages.teachers",
            "messages.classmates",
            "notifications.view",
            "reports.student.view"
        )
        DashboardRole.TEACHER -> setOf(
            "classrooms.view",
            "classrooms.create",
            "classrooms.edit",
            "classrooms.archive",
            "classrooms.members.manage",
            "assignments.view",
            "assignments.create",
            "assignments.edit",
            "assignments.delete",
            "materials.view",
            "materials.manage",
            "grades.view",
            "grades.manage",
            "attendance.view",
            "attendance.mark",
            "academics.view",
            "academics.exams.manage",
            "messages.post",
            "messages.parents",
            "messages.teachers",
            "notifications.view",
            "reports.class.view"
        )
        DashboardRole.GUARDIAN -> setOf(
            "children.view",
            "grades.view.child",
            "attendance.view.child",
            "assignments.view.child",
            "messages.teachers",
            "notifications.view",
            "reports.child.view"
        )
        DashboardRole.ADMIN -> setOf(
            "permissions.manage",
            "users.view",
            "users.create",
            "users.edit",
            "users.delete",
            "users.roles.assign",
            "classrooms.view",
            "classrooms.create",
            "classrooms.edit",
            "classrooms.delete",
            "classrooms.members.manage",
            "academics.view",
            "academics.departments.manage",
            "academics.exams.manage",
            "assignments.view",
            "messages.moderate",
            "messages.delete",
            "notifications.broadcast",
            "institutions.view",
            "institutions.settings.manage",
            "reports.institution.view",
            "audit.view"
        )
    }

    fun searchTeacher(query: String, filter: String): TeacherSearchResponseDto {
        val needle = query.trim().lowercase()
        val students = if (filter == "all" || filter == "students") {
            teacherDashboard.studentDetails
                .filter { it.displayName.lowercase().contains(needle) || it.email.lowercase().contains(needle) || it.courseNames.any { c -> c.lowercase().contains(needle) } }
                .map {
                    TeacherSearchStudentDto(
                        studentId = it.studentId,
                        displayName = it.displayName,
                        email = it.email,
                        courseIds = listOf("prev-c1"),
                        courseNames = it.courseNames,
                        completedAssignments = it.completedAssignments,
                        totalAssignments = it.totalAssignments,
                        missingAssignments = it.missingAssignments,
                        averageScorePercent = it.averageScorePercent
                    )
                }
        } else emptyList()

        val assignments = if (filter == "all" || filter == "assignments") {
            teacherDashboard.assignmentCompletion
                .filter { it.title.lowercase().contains(needle) || it.courseName.lowercase().contains(needle) }
                .map {
                    TeacherSearchAssignmentDto(
                        assignmentId = it.assignmentId,
                        courseId = it.courseId,
                        courseName = it.courseName,
                        title = it.title,
                        type = "ASSIGNMENT",
                        status = "PUBLISHED",
                        dueAt = it.dueAt,
                        points = 20.0,
                        submittedCount = it.submittedCount,
                        totalStudents = it.totalStudents
                    )
                }
        } else emptyList()

        val marks = if (filter == "all" || filter == "marks") {
            listOf(
                TeacherSearchMarkDto("m1", "prev-a1", "Quadratic Quiz", "prev-c1", "Algebra I", "st1", "Aarav Sharma", "aarav@smartclass.test", "RETURNED", 18.4, 20.0, 92.0),
                TeacherSearchMarkDto("m2", "prev-a1", "Quadratic Quiz", "prev-c1", "Algebra I", "st2", "Diya Nair", "diya@smartclass.test", "RETURNED", 16.8, 20.0, 84.0)
            ).filter { it.studentName.lowercase().contains(needle) || it.assignmentTitle.lowercase().contains(needle) || it.courseName.lowercase().contains(needle) }
        } else emptyList()

        return TeacherSearchResponseDto(
            students = students,
            assignments = assignments,
            marks = marks,
            totalMatches = students.size + assignments.size + marks.size,
            latencyMs = 1,
            cached = true
        )
    }

    fun searchAdmin(query: String, filter: String): AdminSearchResponseDto {
        val needle = query.trim().lowercase()
        val students = if (filter == "all" || filter == "students") {
            listOf(
                AdminSearchUserDto("st1", "Aarav Sharma", "aarav@smartclass.test", true, "APPROVED", listOf("STUDENT"), 2, listOf("Algebra I", "Physics 101")),
                AdminSearchUserDto("st2", "Diya Nair", "diya@smartclass.test", true, "APPROVED", listOf("STUDENT"), 2, listOf("Algebra I", "Geometry II"))
            ).filter { it.displayName.lowercase().contains(needle) || it.email.lowercase().contains(needle) || it.classNames.any { c -> c.lowercase().contains(needle) } }
        } else emptyList()

        val teachers = if (filter == "all" || filter == "teachers") {
            listOf(
                AdminSearchUserDto("t1", "Priya Nair", "priya@smartclass.test", true, "APPROVED", listOf("TEACHER"), 2, listOf("Algebra I", "Geometry II")),
                AdminSearchUserDto("t2", "Arjun Rao", "arjun@smartclass.test", true, "PENDING", listOf("TEACHER"), 1, listOf("Physics 101"))
            ).filter { it.displayName.lowercase().contains(needle) || it.email.lowercase().contains(needle) || it.classNames.any { c -> c.lowercase().contains(needle) } }
        } else emptyList()

        val parents = if (filter == "all" || filter == "parents") {
            listOf(
                AdminSearchUserDto("p1", "Rajesh Sharma", "rajesh@smartclass.test", true, "APPROVED", listOf("GUARDIAN"), 0, emptyList())
            ).filter { it.displayName.lowercase().contains(needle) || it.email.lowercase().contains(needle) }
        } else emptyList()

        val financials = if (filter == "all" || filter == "financials") {
            listOf(
                AdminSearchFinancialDto("f1", "STUDENT", "TUITION_FEE", "Term 1 Tuition - Aarav", 15000.0, "INR", "PAID", "Tuition", "Aarav Sharma", "INV-2026-001"),
                AdminSearchFinancialDto("f2", "TEACHER", "STAFF_PAYROLL", "Faculty Payroll - Priya", 42000.0, "INR", "PENDING", "Payroll", "Priya Nair", "PAY-2026-012"),
                AdminSearchFinancialDto("f3", "OFFICE_STAFF", "STAFF_PAYROLL", "Office Admin Salary - Karthik", 24000.0, "INR", "PAID", "Payroll", "Karthik S", "OFC-2026-004"),
                AdminSearchFinancialDto("f4", "INSTITUTION_MANAGEMENT", "EXPENSE", "Campus Lab Maintenance", 18200.0, "INR", "PAID", "Maintenance", "Management", "MGT-2026-009")
            ).filter {
                it.title.lowercase().contains(needle) ||
                    it.userName.orEmpty().lowercase().contains(needle) ||
                    it.referenceNumber.orEmpty().lowercase().contains(needle) ||
                    it.amount.toString().contains(needle) ||
                    it.status.lowercase().contains(needle)
            }
        } else emptyList()

        val classrooms = if (filter == "all" || filter == "classrooms") {
            teacherCourses
                .map { AdminSearchClassroomDto(it.id, it.name, it.section, it.subject, it.classCode, it.status) }
                .filter { it.name.lowercase().contains(needle) || it.subject.orEmpty().lowercase().contains(needle) || it.classCode.orEmpty().lowercase().contains(needle) }
        } else emptyList()

        return AdminSearchResponseDto(
            students = students,
            teachers = teachers,
            parents = parents,
            classrooms = classrooms,
            financials = financials,
            totalMatches = students.size + teachers.size + parents.size + classrooms.size + financials.size,
            latencyMs = 1,
            cached = true
        )
    }
}
