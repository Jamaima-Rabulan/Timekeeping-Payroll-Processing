# ApexStay M3 Login Page Update

- Module: M3
- Local service port: 3003
- Login page: `http://localhost:3003/login`
- Login UI: added or refreshed to match the ApexStay Module 4 login-page visual direction.
- Account registration: not added; accounts remain owned by the central HR module.
- Central HR authentication: not yet connected in this UI-preparation package. The HR API integration, module authorization, session/JWT verification, and route protection are a separate next step.
- Existing module business pages, controllers, models, and database migrations were retained.

Do not treat the login screen alone as an authentication security boundary. Complete central HR authentication and protect all relevant page/API routes before deployment.
