import http from "node:http";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";
const MODEL_CONFIGS_FILE = new URL("./data/model-configs.json", import.meta.url);

const projects = new Map();
const scenarioPacks = new Map();
const modelConfigs = new Map();
const scenarioTypes = [
  { id: "marketing", name: "营销方案", description: "投放优化、增长方案、内容营销等目标。" },
  { id: "research", name: "调研报告", description: "行业、竞品、用户、技术资料调研。" }
];
const tools = [
  {
    id: "mock_search",
    name: "市场搜索工具",
    type: "mock_search",
    description: "模拟收集市场、竞品、行业趋势信息。",
    enabled: true
  },
  {
    id: "mock_analysis",
    name: "投放分析工具",
    type: "mock_analysis",
    description: "模拟分析预算、受众、转化漏斗和优化机会。",
    enabled: true
  },
  {
    id: "mock_document",
    name: "报告生成工具",
    type: "mock_document",
    description: "把执行过程汇总成结构化方案报告。",
    enabled: true
  },
  {
    id: "llm_generate",
    name: "LLM 文案生成",
    type: "llm_generate",
    description: "使用用户配置的大模型生成计划、步骤内容和最终报告；未配置时使用 fallback。",
    enabled: true
  }
];

function now() {
  return new Date().toISOString();
}

function createLog(project, type, message, payload = {}) {
  const log = {
    id: randomUUID(),
    projectId: project.id,
    stepId: payload.stepId || null,
    type,
    message,
    payload,
    createdAt: now()
  };
  project.logs.push(log);
  return log;
}

function modelConfigSummary(config) {
  if (!config) {
    return null;
  }
  return {
    id: config.id,
    name: config.name,
    provider: config.provider,
    baseUrl: config.baseUrl,
    model: config.model,
    temperature: config.temperature,
    maxTokens: config.maxTokens,
    isDefault: config.isDefault,
    hasApiKey: Boolean(config.apiKey),
    createdAt: config.createdAt
  };
}

async function loadModelConfigs() {
  try {
    const raw = await readFile(MODEL_CONFIGS_FILE, "utf8");
    const configs = JSON.parse(raw);
    if (Array.isArray(configs)) {
      modelConfigs.clear();
      for (const config of configs) {
        if (config?.id && config?.name && config?.baseUrl && config?.model) {
          modelConfigs.set(config.id, config);
        }
      }
    }
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn(`Failed to load model configs: ${error.message}`);
    }
  }
}

async function persistModelConfigs() {
  await mkdir(new URL("./data/", import.meta.url), { recursive: true });
  await writeFile(
    MODEL_CONFIGS_FILE,
    JSON.stringify(Array.from(modelConfigs.values()), null, 2),
    "utf8"
  );
}

function defaultModelConfig() {
  return Array.from(modelConfigs.values()).find((config) => config.isDefault) || null;
}

function normalizeBaseUrl(baseUrl) {
  return String(baseUrl || "").replace(/\/+$/, "");
}

function chatCompletionsUrl(config) {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  if (baseUrl.endsWith("/chat/completions")) {
    return baseUrl;
  }
  return `${baseUrl}/chat/completions`;
}

async function callOpenAICompatible(config, messages, options = {}) {
  if (!config?.apiKey || !config?.baseUrl || !config?.model) {
    throw new Error("模型配置缺少 API Key、Base URL 或 Model");
  }
  if (String(config.baseUrl).includes("/anthropic")) {
    throw new Error("当前版本使用 OpenAI-compatible /chat/completions 协议。DeepSeek Base URL 请改为 https://api.deepseek.com/v1");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 30000);

  try {
    const response = await fetch(chatCompletionsUrl(config), {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: Number(config.temperature ?? 0.3),
        max_tokens: Number(config.maxTokens ?? 1600)
      })
    });

    const text = await response.text();
    if (!response.ok) {
      throw new Error(`模型请求失败 ${response.status}: ${text.slice(0, 500)}`);
    }

    const data = JSON.parse(text);
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("模型响应没有 message.content");
    }
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

function extractJsonObject(text) {
  const raw = String(text || "").trim();
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(raw.slice(start, end + 1));
    }
    throw new Error("无法从模型响应中解析 JSON");
  }
}

function scenarioName(scenarioType) {
  return scenarioTypes.find((item) => item.id === scenarioType || item.name === scenarioType)?.name || scenarioType || "通用场景";
}

function createFallbackPlan(goal, scenarioType = "marketing") {
  const prefix = scenarioName(scenarioType).includes("调研") ? "调研" : "业务";
  const steps = [
    {
      title: "理解目标和约束",
      description: `梳理目标、对象、预算、时间范围和成功指标：${goal}`,
      requiresConfirmation: false,
      toolType: "llm_generate"
    },
    {
      title: `收集${prefix}背景信息`,
      description: "调用搜索能力生成市场、竞品和机会摘要。",
      requiresConfirmation: true,
      toolType: "mock_search"
    },
    {
      title: "分析关键机会",
      description: "把背景信息转换成可执行的机会、风险和优先级。",
      requiresConfirmation: false,
      toolType: "mock_analysis"
    },
    {
      title: "生成行动方案",
      description: "形成分阶段执行建议、预算分配和验证指标。",
      requiresConfirmation: false,
      toolType: "llm_generate"
    },
    {
      title: "输出最终报告",
      description: "汇总执行过程、关键发现和下一步建议。",
      requiresConfirmation: false,
      toolType: "mock_document"
    }
  ];

  return steps.map((step, index) => ({
    id: randomUUID(),
    order: index + 1,
    status: "pending",
    output: "",
    expectedOutput: step.expectedOutput || "",
    ...step
  }));
}

function normalizePlanSteps(steps, goal, scenarioType) {
  const source = Array.isArray(steps) && steps.length ? steps : createFallbackPlan(goal, scenarioType);
  return source.slice(0, 12).map((step, index) => ({
    id: randomUUID(),
    order: index + 1,
    title: String(step.title || `步骤 ${index + 1}`).slice(0, 80),
    description: String(step.description || step.reason || "执行该步骤并输出结构化结果。").slice(0, 500),
    status: "pending",
    requiresConfirmation: Boolean(step.requiresConfirmation),
    toolType: step.toolType || step.toolIntent || "llm_generate",
    expectedOutput: step.expectedOutput || "",
    output: ""
  }));
}

async function createPlan(project) {
  const config = modelConfigs.get(project.modelConfigId) || defaultModelConfig();
  if (!config) {
    return {
      steps: createFallbackPlan(project.goal, project.scenarioType),
      source: "fallback",
      summary: "未配置大模型，已使用本地模板生成执行计划。"
    };
  }

  const messages = [
    {
      role: "system",
      content:
        "你是一个目标执行平台的项目规划 Agent。不要输出思维链。你必须返回严格 JSON，不要使用 markdown。"
    },
    {
      role: "user",
      content: [
        "请根据用户目标生成线性串行执行计划。",
        "返回 JSON schema:",
        '{"projectUnderstanding":"...","plan":[{"title":"...","description":"...","toolType":"llm_generate|mock_search|mock_analysis|mock_document","requiresConfirmation":false,"expectedOutput":"..."}],"finalDeliverable":{"type":"research_report|execution_plan|markdown_report","outline":["..."]}}',
        "",
        `项目名称：${project.title}`,
        `场景类型：${scenarioName(project.scenarioType)}`,
        `目标：${project.goal}`,
        `背景：${project.background || "未提供"}`,
        `期望产出：${project.expectedOutputType || "完整 Markdown 方案/报告"}`,
        "",
        "要求：5-8 个步骤；每个步骤要具体；需要外部搜索/能力调用的步骤 requiresConfirmation=true；最后一步必须生成完整报告。"
      ].join("\n")
    }
  ];

  const content = await callOpenAICompatible(config, messages, { timeoutMs: 45000 });
  const parsed = extractJsonObject(content);
  return {
    steps: normalizePlanSteps(parsed.plan, project.goal, project.scenarioType),
    source: "llm",
    summary: parsed.projectUnderstanding || "模型已根据目标生成执行计划。",
    finalDeliverable: parsed.finalDeliverable || null
  };
}

function toolOutput(project, step) {
  const previous = project.steps
    .filter((item) => item.status === "completed")
    .map((item) => item.output)
    .filter(Boolean)
    .join("\n\n");

  if (step.toolType === "mock_search") {
    return [
      "市场摘要：跨境电商在 Google Ads 投放中常见问题集中在关键词分组粗、落地页承接弱、再营销不足。",
      "竞品信号：高转化竞品通常围绕 SKU 利润率、地区季节性和搜索意图拆分广告组。",
      "机会判断：优先建立品牌词防守、核心品类词扩量、购物广告结构优化三条线。"
    ].join("\n");
  }

  if (step.toolType === "mock_analysis") {
    return [
      "分析结果：",
      "- 高优先级：重构广告组，按品类和意图拆分。",
      "- 中优先级：为高毛利 SKU 单独配置预算和否定关键词。",
      "- 风险点：如果没有转化追踪和利润数据，预算建议只能做区间估算。",
      previous ? `- 已引用上游信息：${previous.slice(0, 120)}...` : ""
    ].filter(Boolean).join("\n");
  }

  if (step.toolType === "mock_document") {
    return [
      `# ${project.title}`,
      "",
      "## 执行摘要",
      "本方案围绕目标拆解、市场信息、投放机会和执行动作生成，可作为团队评审和后续复用的基础版本。",
      "",
      "## 建议动作",
      "1. 建立品牌词、品类词、竞品词三类账户结构。",
      "2. 对高毛利 SKU 单独设置预算保护。",
      "3. 每周检查搜索词报告，加入否定关键词。",
      "4. 把转化数据和利润数据接入后再进行预算自动化优化。",
      "",
      "## 可复用经验",
      "该流程可沉淀为跨境电商广告优化场景包，用于同类品牌的投放诊断和方案生成。"
    ].join("\n");
  }

  return [
    `AI 输出：已完成「${step.title}」。`,
    `围绕目标「${project.goal}」生成了一段可执行建议。`,
    previous ? `参考了上游结果：${previous.slice(0, 100)}...` : ""
  ].filter(Boolean).join("\n");
}

function runUntilBlocked(project) {
  project.status = "running";

  while (true) {
    const step = project.steps.find((item) => item.status === "pending");
    if (!step) {
      project.status = "completed";
      const finalStep = project.steps[project.steps.length - 1];
      project.finalOutput = finalStep?.output || "执行完成。";
      createLog(project, "completed", "项目执行完成，已生成最终产出。");
      return project;
    }

    project.currentStepId = step.id;
    step.status = "running";
    createLog(project, "step_started", `开始执行：${step.title}`, { stepId: step.id });

    if (step.requiresConfirmation) {
      step.status = "waiting_confirm";
      project.status = "waiting_user_confirm";
      createLog(project, "confirmation_required", `关键节点需要确认：${step.title}`, {
        stepId: step.id,
        toolType: step.toolType
      });
      return project;
    }

    step.output = toolOutput(project, step);
    step.status = "completed";
    createLog(project, "step_completed", `完成步骤：${step.title}`, {
      stepId: step.id,
      output: step.output
    });
  }
}

function projectSummary(project) {
  return {
    id: project.id,
    title: project.title,
    goal: project.goal,
    background: project.background,
    expectedOutputType: project.expectedOutputType,
    scenarioType: project.scenarioType,
    modelConfigId: project.modelConfigId,
    modelConfigName: modelConfigs.get(project.modelConfigId)?.name || "",
    planSource: project.planSource || "fallback",
    planSummary: project.planSummary || "",
    finalDeliverable: project.finalDeliverable || null,
    status: project.status,
    currentStepId: project.currentStepId,
    finalOutput: project.finalOutput,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    steps: project.steps,
    logs: project.logs
  };
}

function seed() {
  const id = randomUUID();
  const project = {
    id,
    title: "跨境电商 Google Ads 投放优化",
    goal: "帮我为一家跨境电商品牌制定 Google Ads 投放优化方案",
    background: "品牌主营消费电子配件，目标市场为北美，预算有限，需要先找到高确定性优化动作。",
    expectedOutputType: "完整投放优化方案",
    scenarioType: "marketing",
    modelConfigId: null,
    planSource: "fallback",
    planSummary: "种子项目使用本地模板计划。",
    status: "waiting_plan_confirm",
    currentStepId: null,
    finalOutput: "",
    steps: createFallbackPlan("帮我为一家跨境电商品牌制定 Google Ads 投放优化方案", "marketing"),
    logs: [],
    createdAt: now(),
    updatedAt: now()
  };
  createLog(project, "plan_generated", "已基于目标生成可编辑执行计划。");
  projects.set(id, project);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS"
  });
  res.end(JSON.stringify(body));
}

function notFound(res) {
  send(res, 404, { error: "Not found" });
}

function sanitizeErrorMessage(message) {
  return String(message || "未知错误")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 260);
}

function getProject(id) {
  const project = projects.get(id);
  if (!project) {
    return null;
  }
  project.updatedAt = now();
  return project;
}

async function router(req, res) {
  if (req.method === "OPTIONS") {
    send(res, 204, {});
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname.replace(/^\/api/, "");
  const parts = path.split("/").filter(Boolean);

  try {
    if (req.method === "GET" && path === "/health") {
      send(res, 200, { ok: true, time: now() });
      return;
    }

    if (req.method === "GET" && path === "/tools") {
      send(res, 200, tools);
      return;
    }

    if (req.method === "GET" && path === "/scenario-types") {
      send(res, 200, scenarioTypes);
      return;
    }

    if (req.method === "POST" && path === "/scenario-types") {
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      if (!name) {
        send(res, 400, { error: "场景类型名称不能为空" });
        return;
      }
      const id = body.id || name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-") || randomUUID();
      const existing = scenarioTypes.find((item) => item.id === id || item.name === name);
      if (existing) {
        send(res, 200, existing);
        return;
      }
      const scenarioType = {
        id,
        name,
        description: body.description || "用户自定义场景类型。"
      };
      scenarioTypes.push(scenarioType);
      send(res, 201, scenarioType);
      return;
    }

    if (req.method === "GET" && path === "/model-configs") {
      send(res, 200, Array.from(modelConfigs.values()).map(modelConfigSummary));
      return;
    }

    if (req.method === "POST" && path === "/model-configs") {
      const body = await readBody(req);
      if (!body.name || !body.baseUrl || !body.apiKey || !body.model) {
        send(res, 400, { error: "配置名称、Base URL、API Key 和 Model 都不能为空" });
        return;
      }
      if (body.isDefault) {
        for (const config of modelConfigs.values()) {
          config.isDefault = false;
        }
      }
      const id = randomUUID();
      const config = {
        id,
        name: String(body.name).trim(),
        provider: body.provider || "openai-compatible",
        baseUrl: normalizeBaseUrl(body.baseUrl),
        apiKey: String(body.apiKey).trim(),
        model: String(body.model).trim(),
        temperature: Number(body.temperature ?? 0.3),
        maxTokens: Number(body.maxTokens ?? 1600),
        isDefault: Boolean(body.isDefault || modelConfigs.size === 0),
        createdAt: now()
      };
      modelConfigs.set(id, config);
      await persistModelConfigs();
      send(res, 201, modelConfigSummary(config));
      return;
    }

    if (req.method === "DELETE" && parts[0] === "model-configs" && parts[1]) {
      const existed = modelConfigs.delete(parts[1]);
      if (!existed) {
        notFound(res);
        return;
      }
      const configs = Array.from(modelConfigs.values());
      if (configs.length && !configs.some((config) => config.isDefault)) {
        configs[0].isDefault = true;
      }
      await persistModelConfigs();
      send(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && parts[0] === "model-configs" && parts[1] && parts[2] === "test") {
      const config = modelConfigs.get(parts[1]);
      if (!config) {
        notFound(res);
        return;
      }
      const content = await callOpenAICompatible(
        config,
        [
          { role: "system", content: "你是连接测试助手。只回复 JSON。" },
          { role: "user", content: '请回复 {"ok":true,"message":"连接成功"}' }
        ],
        { timeoutMs: 20000 }
      );
      send(res, 200, { ok: true, content });
      return;
    }

    if (req.method === "PATCH" && parts[0] === "tools" && parts[1]) {
      const body = await readBody(req);
      const tool = tools.find((item) => item.id === parts[1]);
      if (!tool) {
        notFound(res);
        return;
      }
      tool.enabled = Boolean(body.enabled);
      send(res, 200, tool);
      return;
    }

    if (req.method === "GET" && path === "/projects") {
      send(res, 200, Array.from(projects.values()).map(projectSummary));
      return;
    }

    if (req.method === "POST" && path === "/projects") {
      const body = await readBody(req);
      const id = randomUUID();
      const project = {
        id,
        title: body.title || body.goal?.slice(0, 28) || "新目标项目",
        goal: body.goal || "",
        background: body.background || "",
        expectedOutputType: body.expectedOutputType || "完整 Markdown 方案/报告",
        scenarioType: body.scenarioType || "marketing",
        modelConfigId: body.modelConfigId || defaultModelConfig()?.id || null,
        planSource: "none",
        planSummary: "",
        finalDeliverable: null,
        status: "draft",
        currentStepId: null,
        finalOutput: "",
        steps: [],
        logs: [],
        createdAt: now(),
        updatedAt: now()
      };
      projects.set(id, project);
      createLog(project, "created", "项目已创建，等待生成计划。");
      send(res, 201, projectSummary(project));
      return;
    }

    if (parts[0] === "projects" && parts[1]) {
      const project = getProject(parts[1]);
      if (!project) {
        notFound(res);
        return;
      }

      if (req.method === "GET" && parts.length === 2) {
        send(res, 200, projectSummary(project));
        return;
      }

      if (req.method === "POST" && parts[2] === "generate-plan") {
        const body = await readBody(req);
        if (body.modelConfigId !== undefined) {
          project.modelConfigId = body.modelConfigId || null;
        }
        project.status = "waiting_plan_confirm";
        try {
          const planResult = await createPlan(project);
          project.steps = planResult.steps;
          project.planSource = planResult.source;
          project.planSummary = planResult.summary;
          project.finalDeliverable = planResult.finalDeliverable || null;
          createLog(
            project,
            "plan_generated",
            planResult.source === "llm"
              ? `模型已生成执行计划：${modelConfigs.get(project.modelConfigId)?.name || "默认模型"}`
              : "未调用模型，已使用本地模板生成执行计划。",
            { source: planResult.source }
          );
        } catch (error) {
          project.steps = createFallbackPlan(project.goal, project.scenarioType);
          project.planSource = "fallback";
          const reason = sanitizeErrorMessage(error.message).slice(0, 180);
          project.planSummary = `模型生成失败，已使用本地模板。原因：${reason}`;
          project.finalDeliverable = null;
          createLog(project, "plan_fallback", project.planSummary);
        }
        project.currentStepId = null;
        project.finalOutput = "";
        send(res, 200, projectSummary(project));
        return;
      }

      if (req.method === "PATCH" && parts[2] === "steps") {
        const body = await readBody(req);
        project.steps = (body.steps || []).map((step, index) => ({
          ...step,
          order: index + 1,
          status: step.status || "pending"
        }));
        createLog(project, "plan_edited", "用户已编辑执行计划。");
        send(res, 200, projectSummary(project));
        return;
      }

      if (req.method === "POST" && parts[2] === "confirm-plan") {
        project.status = "ready";
        project.steps = project.steps.map((step) => ({
          ...step,
          status: "pending",
          output: ""
        }));
        createLog(project, "plan_confirmed", "用户已确认执行计划。");
        send(res, 200, projectSummary(project));
        return;
      }

      if (req.method === "POST" && parts[2] === "run") {
        runUntilBlocked(project);
        send(res, 200, projectSummary(project));
        return;
      }

      if (req.method === "POST" && parts[2] === "steps" && parts[3] && parts[4] === "confirm") {
        const step = project.steps.find((item) => item.id === parts[3]);
        if (!step) {
          notFound(res);
          return;
        }
        if (step.status === "waiting_confirm") {
          createLog(project, "confirmation_approved", `用户确认继续：${step.title}`, { stepId: step.id });
          step.status = "running";
          step.output = toolOutput(project, step);
          step.status = "completed";
          createLog(project, "step_completed", `完成步骤：${step.title}`, {
            stepId: step.id,
            output: step.output
          });
          runUntilBlocked(project);
        }
        send(res, 200, projectSummary(project));
        return;
      }

      if (req.method === "POST" && parts[2] === "steps" && parts[3] && parts[4] === "retry") {
        const index = project.steps.findIndex((item) => item.id === parts[3]);
        if (index === -1) {
          notFound(res);
          return;
        }
        project.steps = project.steps.map((step, stepIndex) => {
          if (stepIndex >= index) {
            return { ...step, status: "pending", output: "" };
          }
          return step;
        });
        project.status = "ready";
        createLog(project, "retry", "已从指定步骤重新执行。", { stepId: parts[3] });
        runUntilBlocked(project);
        send(res, 200, projectSummary(project));
        return;
      }

      if (req.method === "GET" && parts[2] === "logs") {
        send(res, 200, project.logs);
        return;
      }

      if (req.method === "POST" && parts[2] === "save-as-scenario-pack") {
        const pack = {
          id: randomUUID(),
          name: `${project.title}场景包`,
          description: `从项目「${project.title}」沉淀的可复用执行流程。`,
          sourceProjectId: project.id,
          scenarioType: project.scenarioType,
          stepsTemplate: project.steps.map(({ output, status, ...step }) => ({
            ...step,
            id: randomUUID(),
            status: "pending",
            output: ""
          })),
          tools: [...new Set(project.steps.map((step) => step.toolType).filter(Boolean))],
          createdAt: now()
        };
        scenarioPacks.set(pack.id, pack);
        createLog(project, "scenario_saved", `已保存为场景包：${pack.name}`);
        send(res, 201, pack);
        return;
      }
    }

    if (req.method === "GET" && path === "/scenario-packs") {
      send(res, 200, Array.from(scenarioPacks.values()));
      return;
    }

    if (req.method === "POST" && parts[0] === "scenario-packs" && parts[1] && parts[2] === "run") {
      const body = await readBody(req);
      const pack = scenarioPacks.get(parts[1]);
      if (!pack) {
        notFound(res);
        return;
      }
      const id = randomUUID();
      const goal = body.goal || "基于场景包运行一个新的目标项目";
      const project = {
        id,
        title: body.title || pack.name.replace(/场景包$/, "复用项目"),
        goal,
        background: body.background || "",
        expectedOutputType: body.expectedOutputType || "完整 Markdown 方案/报告",
        scenarioType: pack.scenarioType || "marketing",
        modelConfigId: body.modelConfigId || defaultModelConfig()?.id || null,
        planSource: "scenario_pack",
        planSummary: `从场景包「${pack.name}」复用流程。`,
        finalDeliverable: null,
        status: "waiting_plan_confirm",
        currentStepId: null,
        finalOutput: "",
        steps: pack.stepsTemplate.map((step, index) => ({
          ...step,
          id: randomUUID(),
          order: index + 1,
          status: "pending",
          output: ""
        })),
        logs: [],
        createdAt: now(),
        updatedAt: now()
      };
      projects.set(id, project);
      createLog(project, "created_from_scenario", `已从场景包「${pack.name}」创建项目。`);
      send(res, 201, projectSummary(project));
      return;
    }

    notFound(res);
  } catch (error) {
    send(res, 500, {
      error: "Internal server error",
      detail: sanitizeErrorMessage(error.message)
    });
  }
}

await loadModelConfigs();
seed();

http.createServer(router).listen(PORT, HOST, () => {
  console.log(`Goalfy demo API running at http://${HOST}:${PORT}`);
});
