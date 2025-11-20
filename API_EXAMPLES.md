# API Usage Examples

## Generate Intervention

### Request
```bash
curl -X POST http://localhost:3000/api/interventions/generate \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user_123",
    "current_state": {
      "energy_level": 0.3,
      "stress_level": 0.7,
      "focus_level": 0.4,
      "context": "work_meeting"
    },
    "urgency": "high",
    "activity": "sitting at desk",
    "location": "office"
  }'
```

### Response
```json
{
  "success": true,
  "intervention_id": "550e8400-e29b-41d4-a716-446655440000",
  "title": "Time for a Quick Energy Reset",
  "message": "Your energy levels are running low while stress is high. A brief movement break can help reset both your physical and mental state.",
  "actions": [
    {
      "label": "Take a 5-minute walk outside",
      "actionId": "550e8400-e29b-41d4-a716-446655440000_action_0"
    },
    {
      "label": "Do 10 desk stretches",
      "actionId": "550e8400-e29b-41d4-a716-446655440000_action_1"
    },
    {
      "label": "Practice deep breathing for 3 minutes",
      "actionId": "550e8400-e29b-41d4-a716-446655440000_action_2"
    }
  ],
  "delivery_status": "delivered",
  "delivered_channels": ["app_push", "wechat"],
  "scheduled_time": "2025-11-20T10:30:00.000Z"
}
```

## Check Intervention Status

### Request
```bash
curl http://localhost:3000/api/interventions/550e8400-e29b-41d4-a716-446655440000/status
```

### Response
```json
{
  "intervention_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "delivered"
}
```

## Submit Feedback

### Request
```bash
curl -X POST http://localhost:3000/api/interventions/550e8400-e29b-41d4-a716-446655440000/feedback \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user_123",
    "effectiveness": 0.85,
    "user_action": "completed",
    "notes": "The walk really helped clear my mind",
    "outcome_data": {
      "energy_level_after": 0.7,
      "stress_level_after": 0.4,
      "time_taken": 300
    }
  }'
```

### Response
```json
{
  "success": true,
  "message": "Feedback recorded successfully"
}
```

## Get Effectiveness Report

### Request
```bash
curl http://localhost:3000/api/interventions/user/user_123/effectiveness
```

### Response
```json
{
  "user_id": "user_123",
  "effectiveness_report": {
    "movement_activation": {
      "interventionType": "movement_activation",
      "totalDelivered": 15,
      "totalCompleted": 12,
      "totalIgnored": 3,
      "avgEffectiveness": 0.78,
      "avgTimeTaken": 420,
      "lastUpdated": "2025-11-20T10:45:00.000Z"
    },
    "light_exposure": {
      "interventionType": "light_exposure",
      "totalDelivered": 10,
      "totalCompleted": 8,
      "totalIgnored": 2,
      "avgEffectiveness": 0.82,
      "avgTimeTaken": 600,
      "lastUpdated": "2025-11-20T09:30:00.000Z"
    },
    "cognitive_reset": {
      "interventionType": "cognitive_reset",
      "totalDelivered": 8,
      "totalCompleted": 7,
      "totalIgnored": 1,
      "avgEffectiveness": 0.75,
      "avgTimeTaken": 180,
      "lastUpdated": "2025-11-20T08:15:00.000Z"
    }
  }
}
```

## Get Habit Report

### Request
```bash
curl http://localhost:3000/api/interventions/user/user_123/habits
```

### Response
```json
{
  "user_id": "user_123",
  "habit_report": {
    "movement_activation": {
      "interventionType": "movement_activation",
      "consistencyScore": 0.8,
      "retentionRate": 1,
      "automaticity": 0.72,
      "streakDays": 7,
      "lastActionDate": "2025-11-20T10:00:00.000Z"
    },
    "light_exposure": {
      "interventionType": "light_exposure",
      "consistencyScore": 0.75,
      "retentionRate": 0.5,
      "automaticity": 0.65,
      "streakDays": 3,
      "lastActionDate": "2025-11-19T09:30:00.000Z"
    }
  }
}
```

## Health Check

### Request
```bash
curl http://localhost:3000/health
```

### Response
```json
{
  "status": "healthy",
  "timestamp": "2025-11-20T10:50:00.000Z",
  "services": {
    "database": true,
    "redis": true
  }
}
```

## Trace Log Examples

All these API calls generate detailed trace logs in `/trace` directory.

### Example Log Entry (Intervention Generation)
```json
{
  "timestamp": "2025-11-20T10:30:15.234Z",
  "level": "INFO",
  "module": "InterventionOrchestrator",
  "message": "Starting intervention orchestration",
  "data": {
    "userId": "user_123",
    "requestedUrgency": "high"
  }
}
```

### Example Log Entry (Error)
```json
{
  "timestamp": "2025-11-20T10:30:16.123Z",
  "level": "ERROR",
  "module": "NarratorEngine",
  "message": "Failed to generate personalized advice",
  "data": {
    "userId": "user_123",
    "error": "OpenAI API timeout"
  },
  "stack": "Error: OpenAI API timeout\n    at NarratorEngine.generatePersonalizedAdvice..."
}
```

## Debugging with Trace Logs

### Search for specific user's activities:
```typescript
const logs = TraceLogger.searchLogs('user_123', '2025-11-20');
// Returns all log entries for user_123 on that date
```

### Find all errors:
```typescript
const logs = TraceLogger.searchLogs('ERROR', '2025-11-20');
// Returns all error entries
```

### Check intervention flow:
```typescript
const logs = TraceLogger.searchLogs('550e8400-e29b-41d4-a716-446655440000');
// Returns all entries for this intervention
```

This allows you to trace the complete journey of any request through the system!
