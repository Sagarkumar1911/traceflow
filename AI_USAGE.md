# AI Usage Log

This document describes how AI tools were used during the development of TraceFlow, including their roles, development activities, verification processes and improvements made.

## 1. AI Tools Used

### Claude (Anthropic)
Used primarily for:
- Understanding project requirements.
- Creating the initial project structure and folder organization.
- Generating basic code templates and application components.
- Writing initial backend and frontend code.
- Preparing documentation and development guidance.

### CodeZero
Used primarily for:
- Reviewing existing source code.
- Analyzing application logic and architecture.
- Identifying bugs and potential edge cases.
- Reviewing API implementation and database operations.
- Checking test coverage.
- Debugging and suggesting code improvements.
- Reviewing backend security and validation mechanisms.

## 2. Development Workflow

1. Used Claude to understand the project requirements and establish the initial application architecture.
2. Generated initial code structures, templates and basic application functionality with Claude.
3. Used CodeZero to review the generated and existing implementation.
4. Investigated potential bugs, edge cases, concurrency issues and security risks using CodeZero.
5. Independently reviewed the suggestions and verified relevant code and test cases.
6. Used the findings to identify improvements and guide further development.

## 3. CodeZero Development Activities

| # | Task | How CodeZero helped | What I verified myself | Outcome |
| - | ---- | ------------------- | ---------------------- | ------- |
| 1 | Production Service Analysis | Analyzed `productionService.js` and explained FIFO stock allocation, MongoDB transactions, concurrency handling and requestId retry logic. | Checked stock deduction logic, transaction handling and existing concurrency tests. | Identified a requestId validation issue and confirmed that stock deduction and transaction handling were working correctly. |
| 2 | RequestId Validation Improvement | Proposed a fix to compare the original item, quantity and user when the same requestId is reused. | Reviewed both replay paths and checked the six-decimal quantity comparison requirement. | Prepared a solution to prevent conflicting requestId reuse while preserving identical retries. |
| 3 | Test Coverage Review | Analyzed production, lot and traceability tests to identify missing test scenarios and edge cases. | Checked existing test coverage to avoid duplicate test cases and verified which scenarios were already covered. | Identified six additional test scenarios to improve production and traceability test coverage. |
| 4 | Backend Security and Code Quality Review | Reviewed logging, error handling, NoSQL injection protection, authentication, authorization and input validation. | Checked Zod validation, JWT verification, bcrypt hashing, role-based middleware and regex handling. | Identified two medium-level security risks and additional operational improvements. |

## 4. Independent Verification

AI-generated code and recommendations were treated as assistance rather than automatically accepted solutions.

The following areas were independently reviewed:

- Application architecture and folder organization.
- Backend service logic and database operations.
- FIFO stock allocation and transaction handling.
- Request validation and error handling.
- Existing test coverage and potential edge cases.
- Authentication, authorization and security mechanisms.

## 5. Changes and Improvements

Issues identified during AI-assisted reviews were evaluated before deciding on implementation.

Implementation status and testing results are documented separately to distinguish proposed improvements from completed changes.

## 6. Responsible AI Usage

Both tools were used to improve development productivity and code quality.

Claude supported initial development and code generation, while CodeZero supported code analysis, debugging, testing and quality review.

