import express, { Express, Request, Response, NextFunction } from "express";
import cors from "cors";
import dotenv from "dotenv";
import { RateLimiter } from "./Middleware/RateLimiter";

// Types
interface ApiResponse {
  message: string;
  timestamp: string;
  ip: string | number;
}

interface ErrorResponse {
  error: string;
  timestamp: string;
}

// Create Express application
const app: Express = express();
dotenv.config();
const PORT: number = parseInt(process.env.PORT || "3000", 10);

// Middleware
app.use(
  cors({
    origin: process.env.NODE_ENV === "production" ? false : "*",
    credentials: true,
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Request logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path} - IP: ${req.ip}`);
  next();
});

app.use(
  RateLimiter({
    maxTokens: 10,
    refillRate: 1,
    refillInterval: 5000, // 1 token every 5 seconds
    store: "redis",
    redisUrl: process.env.REDIS_URL as string,
  })
);
// Health check endpoint
app.get("/health", (req: Request, res: Response) => {
  const response: ApiResponse = {
    message: "Server is running",
    timestamp: new Date().toISOString(),
    ip: req.ip || "unknown",
  };
  res.status(200).json(response);
});

app.get("/ping", (req: Request, res: Response) => {
  res.status(200).json({"message" : "pong"});
});
// Main endpoint - sayHi
app.get(
  "/sayHi",
  (req: Request, res: Response) => {
    try {
      const response: ApiResponse = {
        message: "hello",
        timestamp: new Date().toISOString(),
        ip: req.ip || "unknown",
      };

      console.log(`[${new Date().toISOString()}] sayHi endpoint accessed`);
      res.status(200).json(response);
    } catch (error) {
      console.error("Error in /sayHi endpoint:", error);
      const errorResponse: ErrorResponse = {
        error: "Internal server error",
        timestamp: new Date().toISOString(),
      };
      res.status(500).json(errorResponse);
    }
  }
);

app.get("/test", (req: Request, res: Response) => {
  res.json({ msg: "test well" });
});
// Catch-all route for undefined endpoints
app.use("*", (req: Request, res: Response) => {
  const errorResponse: ErrorResponse = {
    error: `Route ${req.originalUrl} not found`,
    timestamp: new Date().toISOString(),
  };
  res.status(404).json(errorResponse);
});

// Global error handler
app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  console.error("Unhandled error:", error);

  const errorResponse: ErrorResponse = {
    error:
      process.env.NODE_ENV === "production"
        ? "Something went wrong"
        : error.message,
    timestamp: new Date().toISOString(),
  };

  res.status(500).json(errorResponse);
});

// Graceful shutdown handler
const gracefulShutdown = (signal: string) => {
  console.log(
    `\n[${new Date().toISOString()}] Received ${signal}, shutting down gracefully...`
  );

  server.close((error) => {
    if (error) {
      console.error("Error during server shutdown:", error);
      process.exit(1);
    }

    console.log(`[${new Date().toISOString()}] Server closed successfully`);
    process.exit(0);
  });
};

// Start server
const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `[${new Date().toISOString()}] 🚀 Server is running on port ${PORT}`
  );
  console.log(
    `[${new Date().toISOString()}] 📍 Environment: ${
      process.env.NODE_ENV || "development"
    }`
  );
  console.log(
    `[${new Date().toISOString()}] 🔗 Health check: http://localhost:${PORT}/health`
  );
  console.log(
    `[${new Date().toISOString()}] 👋 Say Hi: http://localhost:${PORT}/sayHi`
  );
});

// Handle server startup errors
server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE") {
    console.error(
      `[${new Date().toISOString()}] ❌ Port ${PORT} is already in use`
    );
  } else {
    console.error(`[${new Date().toISOString()}] ❌ Server error:`, error);
  }
  process.exit(1);
});

// Handle process termination
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Handle uncaught exceptions
process.on("uncaughtException", (error: Error) => {
  console.error(`[${new Date().toISOString()}] ❌ Uncaught Exception:`, error);
  process.exit(1);
});

// Handle unhandled promise rejections
process.on(
  "unhandledRejection",
  (reason: unknown, promise: Promise<unknown>) => {
    console.error(
      `[${new Date().toISOString()}] ❌ Unhandled Rejection`
    );
    // process.exit(1);
  }
);

export default app;
