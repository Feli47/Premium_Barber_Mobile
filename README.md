# Premium Barber Mobile

A mobile app for booking and managing Premium Barber appointments.

Customers can book a visit, choose a barber, change or cancel appointments, and receive local reminders. Barbers and administrators can also access their own workspaces.

## Features

- Account registration and sign-in.
- Services, products and available appointment times.
- Barber selection or random assignment based on availability.
- Booking details, changes, cancellations and history.
- Local appointment reminders and phone calendar integration.
- Barber schedules, pending appointments and admin reports.

## Built with

TypeScript, React Native, Expo and Expo Router.

The app connects to the API in [Premium_Barber](https://github.com/Feli47/Premium_Barber). SQL Server stays on the server and is shared with the website.

## Getting started

Use a Node.js version compatible with [package.json](package.json), Expo Go compatible with SDK 58, and the web/API project on your PC. Connect the PC and phone to the same network, then run:

```powershell
npm ci
npm run probar:lan
```

The setup assistant asks for the web/API project folder, starts the server and checks the connection. When the catalog is connected, scan the QR code with Expo Go. Stop any server already running in Visual Studio before using the assistant.

For a separately hosted API, configure its public URL using [.env.example](.env.example) and run `npm start`. Database and email credentials belong on the server.

## Tests

```powershell
npm run typecheck
npm run lint
npm test
```

## Documentation

- [Full Expo Go, reminders and calendar guide — Spanish](docs/Guia-Expo-Go.md).
- [Version 1.5.1 changes — Spanish](docs/changes/1.5.1.md).

Reminders are local to the phone and update when the app syncs. Device permissions and native behavior should also be checked on a phone with Expo Go.

## Project structure

| Folder | Contents |
| --- | --- |
| `src/app/` | Screens and navigation routes. |
| `src/` | API client, session, booking, calendar, reminders and shared UI. |
| `assets/` | App icons and images. |
| `tests/` | Automated tests. |
| `tools/` | Local network setup assistant. |
| `docs/` | Setup guide and release notes. |

## Author

Felipe Alvariño.
