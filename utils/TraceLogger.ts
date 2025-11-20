import * as fs from 'fs';
import * as path from 'path';

export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR'
}

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  module: string;
  message: string;
  data?: any;
  stack?: string;
}

export class TraceLogger {
  private static instance: TraceLogger;
  private traceDir: string;
  private currentLogFile: string;
  private logStream: fs.WriteStream | null = null;

  private constructor() {
    this.traceDir = path.join(__dirname, '../trace');
    this.ensureTraceDir();
    this.currentLogFile = this.getLogFileName();
    this.openLogStream();
  }

  public static getInstance(): TraceLogger {
    if (!TraceLogger.instance) {
      TraceLogger.instance = new TraceLogger();
    }
    return TraceLogger.instance;
  }

  private ensureTraceDir(): void {
    if (!fs.existsSync(this.traceDir)) {
      fs.mkdirSync(this.traceDir, { recursive: true });
    }
  }

  private getLogFileName(): string {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0]; // YYYY-MM-DD
    return path.join(this.traceDir, `trace-${dateStr}.log`);
  }

  private openLogStream(): void {
    // Check if we need to rotate to a new file
    const newLogFile = this.getLogFileName();
    if (newLogFile !== this.currentLogFile || !this.logStream) {
      if (this.logStream) {
        this.logStream.end();
      }
      this.currentLogFile = newLogFile;
      this.logStream = fs.createWriteStream(this.currentLogFile, { flags: 'a' });
    }
  }

  private writeLog(entry: LogEntry): void {
    this.openLogStream(); // Ensure we're using the right file
    const logLine = JSON.stringify(entry) + '\n';
    if (this.logStream) {
      this.logStream.write(logLine);
    }
  }

  public log(level: LogLevel, module: string, message: string, data?: any): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      module,
      message,
      data: data ? this.sanitizeData(data) : undefined
    };
    this.writeLog(entry);
  }

  public debug(module: string, message: string, data?: any): void {
    this.log(LogLevel.DEBUG, module, message, data);
  }

  public info(module: string, message: string, data?: any): void {
    this.log(LogLevel.INFO, module, message, data);
  }

  public warn(module: string, message: string, data?: any): void {
    this.log(LogLevel.WARN, module, message, data);
  }

  public error(module: string, message: string, error?: Error | any): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: LogLevel.ERROR,
      module,
      message,
      data: error && typeof error === 'object' ? this.sanitizeData(error) : error,
      stack: error instanceof Error ? error.stack : undefined
    };
    this.writeLog(entry);
  }

  private sanitizeData(data: any): any {
    try {
      // Remove circular references and limit depth
      return JSON.parse(JSON.stringify(data, this.getCircularReplacer(), 2));
    } catch (e) {
      return String(data);
    }
  }

  private getCircularReplacer() {
    const seen = new WeakSet();
    return (key: string, value: any) => {
      if (typeof value === 'object' && value !== null) {
        if (seen.has(value)) {
          return '[Circular]';
        }
        seen.add(value);
      }
      return value;
    };
  }

  public close(): void {
    if (this.logStream) {
      this.logStream.end();
      this.logStream = null;
    }
  }

  // Method to read recent logs for debugging
  public static readRecentLogs(lines: number = 100): string[] {
    const instance = TraceLogger.getInstance();
    const logFile = instance.currentLogFile;

    if (!fs.existsSync(logFile)) {
      return [];
    }

    const content = fs.readFileSync(logFile, 'utf-8');
    const allLines = content.trim().split('\n');
    return allLines.slice(-lines);
  }

  // Method to search logs by module or keyword
  public static searchLogs(keyword: string, date?: string): LogEntry[] {
    const instance = TraceLogger.getInstance();
    const targetDate = date || new Date().toISOString().split('T')[0];
    const logFile = path.join(instance.traceDir, `trace-${targetDate}.log`);

    if (!fs.existsSync(logFile)) {
      return [];
    }

    const content = fs.readFileSync(logFile, 'utf-8');
    const lines = content.trim().split('\n').filter(line => line);

    return lines
      .map(line => {
        try {
          return JSON.parse(line) as LogEntry;
        } catch {
          return null;
        }
      })
      .filter(entry => entry !== null)
      .filter(entry =>
        entry!.module.includes(keyword) ||
        entry!.message.includes(keyword) ||
        JSON.stringify(entry!.data || '').includes(keyword)
      ) as LogEntry[];
  }
}

// Export singleton instance
export const logger = TraceLogger.getInstance();
