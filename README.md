# Pocket Refactor

Pocket is a modular, high-performance game engine for web handheld devices. It is built as a complete overhaul of the YAB Handheld game engine, featuring a modern ES module architecture, 10 game ports, real-time Supabase multiplayer, Web Audio chiptune synthesis, PWA support, and a responsive design system.

## Features
- **Modern Modular Architecture**: Built with Vite and ES modules for efficient code splitting and development.
- **Game Engine**: Fixed-timestep game loop at 60 FPS with state interpolation.
- **Retro Audio**: Procedural Web Audio API chiptune synthesis and SFX.
- **Multiplayer**: Real-time multiplayer support via Supabase.
- **PWA Ready**: Installable with offline capabilities and custom device skins.
- **Design System**: Flexible CSS-based themes and skins for different handheld form factors.
- **Secure**: Web Crypto PBKDF2 password hashing for user accounts.
- **CI/CD**: Fully automated pipeline with GitHub Actions.

## Getting Started
1. Clone the repository.
2. Install dependencies: `npm install`
3. Set up environment: Copy `js/config.example.js` to `js/config.js` and fill in Supabase credentials.
4. Run in development: `npm run dev`
5. Build for production: `npm run build`

## License
MIT
