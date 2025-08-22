# Express TypeScript Server

A production-ready Express server built with TypeScript, featuring robust error handling, logging, and proper middleware configuration.

## Features

- ✅ **TypeScript Support**: Full TypeScript implementation with strict type checking
- ✅ **Express Framework**: Fast, unopinionated web framework for Node.js
- ✅ **CORS Support**: Cross-Origin Resource Sharing enabled
- ✅ **Error Handling**: Comprehensive error handling with graceful shutdown
- ✅ **Request Logging**: Built-in request logging with timestamps
- ✅ **Health Check**: Health check endpoint for monitoring
- ✅ **Production Ready**: Optimized for production deployment

## API Endpoints

### GET /sayHi
Returns a simple greeting message.

**Response:**
```json
{
  "message": "hello",
  "timestamp": "2025-01-27T10:30:00.000Z"
}
```

### GET /health
Health check endpoint for monitoring server status.

**Response:**
```json
{
  "message": "Server is running",
  "timestamp": "2025-01-27T10:30:00.000Z"
}
```

## Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

## Development

1. **Start the development server:**
   ```bash
   npm run dev
   ```
   
   The server will start on port 3000 with hot reloading enabled.

2. **Test the endpoints:**
   - Health check: http://localhost:3000/health
   - Say Hi: http://localhost:3000/sayHi

## Production

1. **Build the project:**
   ```bash
   npm run build
   ```

2. **Start the production server:**
   ```bash
   npm start
   ```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `NODE_ENV` | Environment mode | `development` |

## Scripts

- `npm run dev` - Start development server with hot reloading
- `npm run build` - Build TypeScript to JavaScript
- `npm start` - Start production server
- `npm run clean` - Remove build directory

## Project Structure

```
├── src/
│   └── server.ts          # Main server file
├── dist/                  # Compiled JavaScript (after build)
├── package.json           # Dependencies and scripts
├── tsconfig.json          # TypeScript configuration
└── README.md             # This file
```

## Error Handling

The server includes comprehensive error handling:

- **Global Error Handler**: Catches and logs all unhandled errors
- **404 Handler**: Returns proper JSON response for undefined routes
- **Graceful Shutdown**: Handles SIGTERM and SIGINT signals
- **Uncaught Exceptions**: Logs and exits gracefully on uncaught exceptions
- **Unhandled Rejections**: Proper handling of promise rejections

## Logging

All requests are logged with timestamps and IP addresses. Server events including startup, shutdown, and errors are logged with ISO timestamps.

## CORS Configuration

CORS is configured to:
- Allow all origins in development
- Restrict origins in production (customize as needed)
- Enable credentials

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

ISC