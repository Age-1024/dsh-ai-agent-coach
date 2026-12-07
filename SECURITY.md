# Security Policy

## Reporting a vulnerability

Please do not open a public issue for a security vulnerability. Use GitHub's private vulnerability reporting for this repository, or contact the repository owner through the email listed on the GitHub profile.

Include:

- affected version or commit;
- reproducible steps;
- impact and exploitability;
- a suggested mitigation, if available.

## Safety boundary

AI Agent Coach is designed to generate and review task contracts. It must not silently edit files, execute shell commands, access production data, deploy changes, or expose credentials. Reports that violate this boundary are treated as high priority.

## Supported versions

Only the latest published release and the `master` branch receive fixes by default.
