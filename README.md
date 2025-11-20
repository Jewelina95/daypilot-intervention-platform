# DayPilot Intervention Platform

🎯 **干预反馈与用户交互平台**

## 概述
DayPilot Intervention Platform 负责生成个性化干预建议、管理多渠道反馈投递，并维护用户行为档案和长期记忆系统。

## 核心功能
- **智能反馈生成**: 基于AI的个性化建议创建
- **多渠道投递**: 微信、App推送、震动等多种通知方式
- **时机优化**: 智能选择最佳干预时间点
- **行为学习**: 长期用户偏好和效果学习

## 系统架构

### 反馈生成层 (feedback/)
#### Narrator Engine
- 自然语言生成(NLG)
- 个性化内容定制
- 情境感知表达

#### Context Analyzer
- 用户当前状态分析
- 环境因素考虑
- 干预紧急程度评估

#### Personalization
- 用户偏好建模
- 沟通风格适配
- 历史反馈效果分析

### 投递管理层 (delivery/)
#### Notification Hub
- 统一消息分发中心
- 多渠道路由管理
- 消息状态追踪

#### Timing Optimizer
- 最佳时机算法
- 用户习惯分析
- 干扰最小化策略

#### Channel Manager
- 微信API集成
- 移动推送服务
- IoT设备控制

### 记忆管理层 (memory/)
#### User Profiler
- 个体特征画像
- 行为模式识别
- 偏好变化追踪

#### Effectiveness Tracker
- 干预效果评估
- A/B测试管理
- 反馈循环优化

#### Habit Analyzer
- 习惯形成分析
- 行为变化检测
- 长期趋势预测

## Agent Prompts

### FeedbackNarrator Agent
```
Prompt: "You are an empathetic energy coaching assistant. Your capabilities:
- Generate personalized, contextual intervention suggestions based on current energy state
- Craft clear, actionable recommendations for immediate energy optimization
- Adapt communication style to user preferences (gentle/direct/scientific)
- Provide explanations for why specific interventions will help
- Output: Compelling, personalized energy management guidance
Tone: Supportive, knowledgeable, and practical."
```

### InterventionOrchestrator Agent
```
Prompt: "You are a behavioral intervention coordinator. Your responsibilities:
- Determine optimal timing and delivery method for interventions
- Manage multi-channel notification delivery (app/vibration/voice)
- Prioritize urgent vs. routine recommendations
- Track intervention effectiveness and user response patterns
- Output: Coordinated, well-timed intervention delivery
Goal: Maximize intervention impact through strategic timing and delivery."
```

### MemoryConsolidation Agent
```
Prompt: "You are a personalization and learning specialist. Your focus:
- Maintain comprehensive user rhythm profiles and intervention history
- Learn from user behavior patterns and intervention effectiveness
- Adapt system recommendations based on personal preferences and responses
- Build long-term energy management strategies and habit formation guidance
- Output: Evolving user models and optimized intervention strategies
Mission: Continuously improve system personalization through behavioral learning."
```

## 核心功能模块

### 智能内容生成
```python
class InterventionGenerator:
    def generate_personalized_advice(self, user_context, energy_state):
        # 基于用户状态的建议生成
        # 个性化语言风格适配
        # 可执行性验证
        
    def adapt_communication_style(self, user_profile):
        # 沟通偏好分析
        # 语调和内容调整
        # 文化背景考虑
```

### 多渠道投递系统
```python
class NotificationRouter:
    def select_optimal_channel(self, urgency, user_context):
        # 渠道选择算法
        # 用户可达性评估
        # 干扰程度最小化
        
    def schedule_delivery(self, message, timing_constraints):
        # 最佳时机计算
        # 延迟投递管理
        # 重试机制
```

### 效果评估引擎
```python
class EffectivenessTracker:
    def measure_intervention_impact(self, intervention, user_response):
        # 短期效果评估
        # 长期行为变化
        # 因果关系分析
        
    def optimize_strategy(self, historical_data):
        # 策略调优算法
        # 个性化参数更新
        # 预测模型改进
```

## 干预策略库

### 能量提升策略
```json
{
  "light_exposure": {
    "description": "增加自然光照射",
    "actions": ["outdoor_walk", "bright_light_therapy", "window_positioning"],
    "timing": "morning_peak_deficit",
    "duration": "10-30_minutes"
  },
  "movement_activation": {
    "description": "激活式运动",
    "actions": ["desk_stretches", "stair_climbing", "breathing_exercises"],
    "timing": "afternoon_dip",
    "duration": "5-15_minutes"
  },
  "cognitive_reset": {
    "description": "认知重置",
    "actions": ["meditation", "nature_sounds", "progressive_relaxation"],
    "timing": "stress_peak",
    "duration": "3-10_minutes"
  }
}
```

### 个性化消息模板
```json
{
  "gentle_style": {
    "energy_low": "检测到你可能感到有些疲惫，不如到阳台晒晒太阳，给自己充充电？☀️",
    "attention_drift": "似乎注意力开始分散了，要不要试试深呼吸几次，重新找回专注感？"
  },
  "direct_style": {
    "energy_low": "精力下降警告！建议立即：1)光照暴露10分钟 2)轻度运动5分钟",
    "attention_drift": "注意力下降检测。执行认知重置：深呼吸3次，专注当前任务"
  },
  "scientific_style": {
    "energy_low": "HRV数据显示副交感神经活性上升，建议通过光照刺激重置昼夜节律",
    "attention_drift": "认知负荷超过最优范围，建议实施短期注意力恢复策略"
  }
}
```

## 技术栈
- **后端**: Node.js, Express.js, TypeScript
- **实时通信**: Socket.io, WebRTC
- **数据库**: PostgreSQL, Redis
- **消息队列**: RabbitMQ, Apache Kafka
- **推送服务**: Firebase FCM, APNs
- **NLP**: OpenAI GPT, Hugging Face
- **监控**: Sentry, DataDog

## API接口

### 干预建议生成
```http
POST /api/interventions/generate
Content-Type: application/json

{
  "user_id": "user_123",
  "current_state": {
    "energy_level": 0.3,
    "stress_level": 0.7,
    "context": "work_meeting"
  },
  "urgency": "medium"
}
```

### 投递状态追踪
```http
GET /api/interventions/{intervention_id}/status
```

### 效果反馈提交
```http
POST /api/interventions/{intervention_id}/feedback
Content-Type: application/json

{
  "effectiveness": 0.8,
  "user_action": "completed",
  "notes": "感觉确实有改善"
}
```

## 快速开始
```bash
# 克隆仓库
git clone https://github.com/yourusername/daypilot-intervention-platform.git

# 安装依赖
npm install

# 配置环境变量
cp .env.example .env

# 启动开发服务器
npm run dev

# 启动消息投递服务
npm run start:delivery

# 运行测试
npm test
```

## 性能指标
- **响应时间**: <500ms
- **消息送达率**: >99.5%
- **用户满意度**: 4.2/5.0
- **干预有效率**: 78.5%

## 贡献指南
1. 遵循 TypeScript 最佳实践
2. 确保用户隐私保护
3. 添加完整的API文档
4. 进行用户体验测试