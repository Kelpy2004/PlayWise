# Security

## Reporting a problem

Please don't open a public issue for a security problem. Use [private vulnerability reporting](https://github.com/Kelpy2004/PlayWise/security/advisories/new) on GitHub, which only I can see.

Include the page or API route, the steps to reproduce it, and what someone could do with it. I maintain this project on my own, so I can't promise a response time, but I read every report.

Please test against a local copy in demo mode. Don't run load tests or automated scanners against the live site, and don't try to access other people's accounts.

## Supported version

Only the code on `master`, which is what the live site runs, gets security fixes.

## How the app protects accounts

The auth and security sections of the [architecture notes](docs/ARCHITECTURE.md#auth) describe password hashing, tokens, rate limits and the Content Security Policy.
