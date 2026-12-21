\# MediRoute AI

\### Emergency Patient Routing \& Hospital Coordination Platform



MediRoute AI is a web-based emergency coordination prototype designed to support patients, ambulance drivers, hospital staff, and administrators through a centralized platform.



It combines emergency request management, ambulance location tracking, hospital recommendation support, notifications, and an AI-powered medical information assistant.



> \*\*Project status:\*\* Rule-based decision-support prototype. It does not provide real ambulance dispatch, medical diagnosis, guaranteed hospital availability, or emergency response services.



\## Key Features



\### Patient

\- Patient registration and login.

\- Emergency SOS request submission.

\- Emergency request history.

\- Ambulance assignment status and live location tracking.

\- Hospital recommendations and comparison.

\- Hospital recommendation history.

\- AI Medical Assistant with English, Tamil, and Tanglish support.

\- In-app and browser notifications.



\### Ambulance Driver

\- Driver dashboard.

\- Assigned emergency information.

\- GPS location updates.

\- Pickup and completion status updates.



\### Hospital Staff

\- Hospital dashboard.

\- Emergency request management.

\- Accept or reject emergency requests.

\- Hospital bed availability reporting.

\- Availability verification timestamps.



\### Administrator

\- Emergency overview dashboard.

\- Ambulance and hospital information.

\- User and hospital response statistics.

\- Ambulance assignment management.



\## Technology Stack



| Layer | Technologies |

|---|---|

| Frontend | Next.js 15, React 19, TypeScript |

| Styling | Tailwind CSS 4 |

| Backend | Node.js, Express 5, TypeScript |

| Database | PostgreSQL |

| ORM | Prisma 6 |

| Authentication | JWT, bcryptjs |

| AI Assistant | OpenAI API |

| Maps and Routing | Leaflet, OpenStreetMap, OSRM |

| Notifications | Web Push API |



\## Project Structure



```text

MediRoute-AI/

│

├── backend/

│   ├── middleware/

│   ├── prisma/

│   │   └── migrations/

│   ├── routes/

│   ├── services/

│   ├── prisma.ts

│   ├── server.ts

│   ├── package.json

│   └── tsconfig.json

│

├── frontend/

│   ├── app/

│   │   ├── admin-dashboard/

│   │   ├── assistant/

│   │   ├── dashboard/

│   │   ├── driver-dashboard/

│   │   ├── emergency/

│   │   ├── find-hospital/

│   │   ├── history/

│   │   ├── hospital-dashboard/

│   │   ├── login/

│   │   ├── register/

│   │   ├── recommendation-history/

│   │   └── tracking/

│   ├── public/

│   ├── package.json

│   └── next.config.ts

│

└── .gitignore

```



\## Prerequisites



Install the following before running the project:



\- Node.js and npm

\- PostgreSQL

\- Git



\## Installation and Setup



\### 1. Clone the repository



```bash

git clone <YOUR\_GITHUB\_REPOSITORY\_URL>

cd MediRoute-AI

```



\### 2. Configure the Backend



```bash

cd backend

npm install

```



Create a `.env` file inside the `backend` folder.



Configure these environment variables:



```env

DATABASE\_URL="YOUR\_POSTGRESQL\_CONNECTION\_STRING"

JWT\_SECRET="YOUR\_STRONG\_SECRET\_AT\_LEAST\_32\_CHARACTERS"

PORT=5000



FRONTEND\_URL="http://localhost:3000"



OPENAI\_API\_KEY="YOUR\_OPENAI\_API\_KEY"



VAPID\_PUBLIC\_KEY="YOUR\_VAPID\_PUBLIC\_KEY"

VAPID\_PRIVATE\_KEY="YOUR\_VAPID\_PRIVATE\_KEY"

VAPID\_SUBJECT="mailto:YOUR\_EMAIL\_ADDRESS"

```



Generate Prisma Client and apply database migrations:



```bash

npx prisma generate

npx prisma migrate deploy

```



Start the backend development server:



```bash

npm run dev

```



Backend default address:



`http://localhost:5000`



\### 3. Configure the Frontend



Open another terminal:



```bash

cd frontend

npm install

```



Create `.env.local` inside the `frontend` folder:



```env

NEXT\_PUBLIC\_API\_URL=http://localhost:5000/api

NEXT\_PUBLIC\_VAPID\_PUBLIC\_KEY="YOUR\_VAPID\_PUBLIC\_KEY"

```



Start the frontend:



```bash

npm run dev

```



Frontend default address:



`http://localhost:3000`



\## Verification



Backend type checking:



```bash

npm run typecheck

```



Backend production build:



```bash

npm run build

```



Frontend type checking:



```bash

npx tsc --noEmit

```



Frontend production build:



```bash

npm run build

```



\## Security Notes



\- Never commit `.env` or `.env.local` files.

\- Never expose OpenAI API keys or VAPID private keys in frontend code.

\- Use strong JWT secrets.

\- Configure CORS with trusted frontend origins.

\- Use authenticated and role-protected API endpoints.

\- Protect patient and location information.



\## Important Medical and Emergency Disclaimer



MediRoute AI is an educational and decision-support prototype.



\- Hospital availability is based on staff-reported information and may become outdated.

\- Hospital recommendations are experimental and are not guaranteed medical decisions.

\- Ambulance GPS tracking and assignment are prototype functionalities, not a real emergency dispatch service.

\- The AI Medical Assistant provides general health information only. It does not diagnose conditions or prescribe medicines.



\*\*For actual medical emergencies in India, call 112 or contact local emergency services immediately. Do not depend on this prototype for emergency assistance.\*\*



\## Future Enhancements



\- Production deployment.

\- Improved security and privacy controls.

\- Real-time hospital system integrations.

\- Verified ambulance service integrations.

\- Mobile application support in the future.



\## License



This project is developed for educational and prototype purposes.

