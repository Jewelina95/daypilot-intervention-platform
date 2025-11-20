-- DayPilot Intervention Platform Database Schema

-- Users table
CREATE TABLE IF NOT EXISTS users (
    user_id VARCHAR(255) PRIMARY KEY,
    preferred_style VARCHAR(50),
    timezone VARCHAR(100) DEFAULT 'UTC',
    language VARCHAR(10) DEFAULT 'zh-CN',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User preferences
CREATE TABLE IF NOT EXISTS user_preferences (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(user_id) ON DELETE CASCADE,
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    preferred_channels TEXT[], -- Array of delivery channels
    intervention_frequency VARCHAR(20) DEFAULT 'medium',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Energy state history
CREATE TABLE IF NOT EXISTS energy_states (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(user_id) ON DELETE CASCADE,
    energy_level DECIMAL(3,2),
    stress_level DECIMAL(3,2),
    focus_level DECIMAL(3,2),
    mood_score DECIMAL(3,2),
    hrv_rmssd DECIMAL(10,2),
    hrv_sdnn DECIMAL(10,2),
    context VARCHAR(255),
    activity VARCHAR(255),
    location VARCHAR(255),
    time_of_day VARCHAR(50),
    day_of_week VARCHAR(20),
    weather_conditions VARCHAR(100),
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Interventions
CREATE TABLE IF NOT EXISTS interventions (
    intervention_id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(user_id) ON DELETE CASCADE,
    intervention_type VARCHAR(100),
    urgency VARCHAR(50),
    title VARCHAR(500),
    message TEXT,
    reasoning TEXT,
    generated_by VARCHAR(100),
    context_hash VARCHAR(100),
    model_version VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Intervention actions
CREATE TABLE IF NOT EXISTS intervention_actions (
    id SERIAL PRIMARY KEY,
    intervention_id VARCHAR(255) REFERENCES interventions(intervention_id) ON DELETE CASCADE,
    action_id VARCHAR(255),
    label TEXT,
    action_order INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Delivery records
CREATE TABLE IF NOT EXISTS delivery_records (
    id SERIAL PRIMARY KEY,
    intervention_id VARCHAR(255) REFERENCES interventions(intervention_id) ON DELETE CASCADE,
    channel VARCHAR(50),
    status VARCHAR(50),
    scheduled_time TIMESTAMP,
    delivered_at TIMESTAMP,
    attempts INTEGER DEFAULT 0,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Intervention feedback
CREATE TABLE IF NOT EXISTS intervention_feedback (
    id SERIAL PRIMARY KEY,
    intervention_id VARCHAR(255) REFERENCES interventions(intervention_id) ON DELETE CASCADE,
    user_id VARCHAR(255) REFERENCES users(user_id) ON DELETE CASCADE,
    effectiveness DECIMAL(3,2),
    user_action VARCHAR(50),
    notes TEXT,
    energy_level_after DECIMAL(3,2),
    stress_level_after DECIMAL(3,2),
    time_taken INTEGER, -- in seconds
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Effectiveness metrics
CREATE TABLE IF NOT EXISTS effectiveness_metrics (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(user_id) ON DELETE CASCADE,
    intervention_type VARCHAR(100),
    total_delivered INTEGER DEFAULT 0,
    total_completed INTEGER DEFAULT 0,
    total_ignored INTEGER DEFAULT 0,
    avg_effectiveness DECIMAL(3,2),
    avg_time_taken DECIMAL(10,2),
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, intervention_type)
);

-- Habit formation metrics
CREATE TABLE IF NOT EXISTS habit_metrics (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(user_id) ON DELETE CASCADE,
    intervention_type VARCHAR(100),
    consistency_score DECIMAL(3,2),
    retention_rate DECIMAL(3,2),
    automaticity DECIMAL(3,2),
    streak_days INTEGER DEFAULT 0,
    last_action_date TIMESTAMP,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, intervention_type)
);

-- Energy patterns
CREATE TABLE IF NOT EXISTS energy_patterns (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(user_id) ON DELETE CASCADE,
    time_of_day VARCHAR(50),
    day_of_week VARCHAR(20),
    avg_energy_level DECIMAL(3,2),
    sample_count INTEGER DEFAULT 1,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, time_of_day, day_of_week)
);

-- Responsive hours (times when user is most responsive)
CREATE TABLE IF NOT EXISTS responsive_hours (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(user_id) ON DELETE CASCADE,
    hour_of_day VARCHAR(5), -- HH:00 format
    responsiveness_score DECIMAL(3,2),
    sample_count INTEGER DEFAULT 1,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, hour_of_day)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_energy_states_user_time ON energy_states(user_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_interventions_user_created ON interventions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_user_submitted ON intervention_feedback(user_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_intervention ON intervention_feedback(intervention_id);
CREATE INDEX IF NOT EXISTS idx_delivery_records_intervention ON delivery_records(intervention_id);
CREATE INDEX IF NOT EXISTS idx_effectiveness_user ON effectiveness_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_habit_metrics_user ON habit_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_energy_patterns_user ON energy_patterns(user_id);

-- Function to update timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for auto-updating timestamps
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_preferences_updated_at BEFORE UPDATE ON user_preferences
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_delivery_records_updated_at BEFORE UPDATE ON delivery_records
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
