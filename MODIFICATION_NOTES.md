# SWQMS modification: phone camera sample entry

## What was added
- New **Add Water Sample** page available to authenticated Admin and Operator accounts.
- Phone-friendly camera/photo picker using the rear-camera capture hint.
- Image preview, remove-photo option, JPG/PNG/WEBP validation, and 5 MB limit.
- Manual sample form for location, coordinates, timestamp, and the existing water-quality parameters.
- New authenticated API endpoint: `POST /api/data/sample`.
- Sample photo path, notes, and submitting username are stored with the WaterData document.
- Uploaded photos are stored locally under `backend/uploads/` for development.

## Important limitations
- A photo is only attached as evidence. It cannot measure pH, TDS, bacteria, or chemical contamination.
- Enter values from a field/laboratory test. The application calculates its existing WQI from the values provided.
- Local filesystem uploads are suitable for local development. For production hosting, configure persistent object storage (for example, Cloudinary or S3), because some hosts erase local uploaded files during redeploy/restart.
- The browser camera picker behaves differently across phones and browsers. A deployed site should use HTTPS.

## Run it on Windows CMD
Keep your existing `backend/.env` file private and in place. It is intentionally not included in this ZIP.

Terminal 1:
```cmd
cd path\to\Smart-Water-Quality-Monitoring-System\backend
npm install
npm start
```

Terminal 2:
```cmd
cd path\to\Smart-Water-Quality-Monitoring-System\frontend
npm install
npm run dev
```

Open `http://localhost:3000`, sign in as an existing Admin or Operator, and select **Add Water Sample**.

If you extract this ZIP as a separate copy, create `backend/.env` from `backend/.env.example` and enter your own MongoDB URL and a new JWT secret. Do not share the `.env` file.

## Files changed
- `backend/models/WaterData.js`
- `backend/routes/data.js`
- `backend/server.js`
- `backend/.env.example` (safe template only)
- `frontend/src/pages/SampleEntry.jsx` (new)
- `frontend/src/App.jsx`
- `frontend/src/components/Layout.jsx`
- `frontend/src/index.css`
- `.gitignore`
- `README.md`

## Operator account management update

- Admin can create operator accounts from the Admin page.
- Admin can view the operator list and delete operator accounts.
- Operator passwords are hashed with bcrypt before storage.
- The backend fixes the role to `operator`; clients cannot create admin accounts through this endpoint.
- Operator account endpoints are protected by JWT authentication and admin-role authorization.
- Existing `users` MongoDB collection is reused; no new database or collection is required.
- Fixed the missing `computeWQI` import in `backend/routes/data.js`.

## Operator sample visibility update

- Authenticated operator requests to `/api/data`, `/api/data/locations`, `/api/data/latest`, `/api/data/timeseries`, and `/api/data/summary` are now scoped to `recordedBy: req.user.username`.
- Admin requests continue to see all water records.
- CSV and PDF sample reports use the same role-based sample visibility. Operator PDF reports do not include global alerts.
- The dashboard displays a note for operators explaining that readings and reports are limited to their own submissions.
- Existing historical/imported records without `recordedBy` remain visible to Admin, but are not shown to Operators. New manually submitted samples already save `recordedBy` from the authenticated username.
