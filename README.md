# Fesvebi

A non-profit platform where donors fund cash scholarships at Georgian public schools.

- Rules, repo map and commands: [AGENTS.md](AGENTS.md)
- Technical design (Georgian): [docs/technical-design.md](docs/technical-design.md)
- UI design: [docs/design/README.md](docs/design/README.md)

## Make someone an operator

Only this command gives the operator role; there is no page or endpoint for it. The person first signs in on the site once, so that the user exists. Then:

```
pnpm exec turbo run build --filter=api
pnpm --filter api cli operator:grant <email>
```

- The command reads the root `.env`. A variable that is already set in the shell wins, so for another environment set its `DATABASE_URL` there first.
- If nobody has this email address, it changes nothing and exits with code 1.
- The operator then turns on 2FA at `/operator/two-factor` with an authenticator app and saves the backup codes. Operator endpoints answer 403 `TWO_FACTOR_REQUIRED` until the current session has passed 2FA.
