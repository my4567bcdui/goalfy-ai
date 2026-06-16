import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Boxes,
  Brain,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  FileText,
  Goal,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Sparkles,
  Trash2
} from "lucide-react";
import "./styles.css";

const API_BASE = "http://localhost:8787/api";

type View = "projects" | "new" | "execute" | "scenarios" | "tools" | "models";
type ProjectStatus =
  | "draft"
  | "waiting_plan_confirm"
  | "ready"
  | "running"
  | "waiting_user_confirm"
  | "completed"
  | "failed";
type StepStatus = "pending" | "running" | "waiting_confirm" | "completed" | "failed" | "skipped";

type PlanStep = {
  id: string;
  order: number;
  title: string;
  description: string;
  status: StepStatus;
  requiresConfirmation: boolean;
  toolType: string;
  expectedOutput?: string;
  output: string;
};

type ExecutionLog = {
  id: string;
  type: string;
  message: string;
  stepId?: string | null;
  payload?: Record<string, unknown>;
  createdAt: string;
};

type Project = {
  id: string;
  title: string;
  goal: string;
  background?: string;
  expectedOutputType?: string;
  scenarioType: string;
  modelConfigId?: string | null;
  modelConfigName?: string;
  planSource?: string;
  planSummary?: string;
  finalDeliverable?: unknown;
  status: ProjectStatus;
  currentStepId: string | null;
  finalOutput: string;
  steps: PlanStep[];
  logs: ExecutionLog[];
  createdAt: string;
  updatedAt: string;
};

type ScenarioPack = {
  id: string;
  name: string;
  description: string;
  sourceProjectId: string;
  scenarioType?: string;
  stepsTemplate: PlanStep[];
  tools: string[];
  createdAt: string;
};

type ScenarioType = {
  id: string;
  name: string;
  description: string;
};

type ModelConfig = {
  id: string;
  name: string;
  provider: string;
  baseUrl: string;
  model: string;
  temperature: number;
  maxTokens: number;
  isDefault: boolean;
  hasApiKey: boolean;
  createdAt: string;
};

type ToolAsset = {
  id: string;
  name: string;
  type: string;
  description: string;
  enabled: boolean;
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || body.error || "Request failed");
  }

  return response.json();
}

function statusLabel(status: ProjectStatus | StepStatus) {
  const labels: Record<string, string> = {
    draft: "草稿",
    waiting_plan_confirm: "待确认计划",
    ready: "待执行",
    running: "执行中",
    waiting_user_confirm: "等待确认",
    completed: "已完成",
    failed: "失败",
    pending: "等待中",
    waiting_confirm: "待确认",
    skipped: "已跳过"
  };
  return labels[status] || status;
}

function toolLabel(type: string) {
  const labels: Record<string, string> = {
    none: "无工具",
    mock_search: "搜索工具",
    mock_analysis: "分析工具",
    mock_document: "文档工具",
    llm_generate: "LLM 生成"
  };
  return labels[type] || type;
}

function useAsyncAction() {
  const [busy, setBusy] = useState(false);
  const run = async <T,>(action: () => Promise<T>) => {
    setBusy(true);
    try {
      return await action();
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function App() {
  const [view, setView] = useState<View>("projects");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [scenarioPacks, setScenarioPacks] = useState<ScenarioPack[]>([]);
  const [tools, setTools] = useState<ToolAsset[]>([]);
  const [scenarioTypes, setScenarioTypes] = useState<ScenarioType[]>([]);
  const [modelConfigs, setModelConfigs] = useState<ModelConfig[]>([]);
  const [error, setError] = useState("");

  const selectedProject = projects.find((project) => project.id === selectedProjectId) || projects[0];

  const refresh = async () => {
    const [projectList, packList, toolList, scenarioTypeList, modelConfigList] = await Promise.all([
      request<Project[]>("/projects"),
      request<ScenarioPack[]>("/scenario-packs"),
      request<ToolAsset[]>("/tools"),
      request<ScenarioType[]>("/scenario-types"),
      request<ModelConfig[]>("/model-configs")
    ]);
    setProjects(projectList);
    setScenarioPacks(packList);
    setTools(toolList);
    setScenarioTypes(scenarioTypeList);
    setModelConfigs(modelConfigList);
    if (!selectedProjectId && projectList[0]) {
      setSelectedProjectId(projectList[0].id);
    }
  };

  useEffect(() => {
    refresh().catch((caught) => setError(caught.message));
  }, []);

  const openProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setView("execute");
  };

  const nav = [
    { id: "projects" as const, label: "项目", icon: Goal },
    { id: "new" as const, label: "新建目标", icon: Plus },
    { id: "execute" as const, label: "执行台", icon: Play },
    { id: "scenarios" as const, label: "场景包", icon: Archive },
    { id: "tools" as const, label: "能力资产", icon: Boxes },
    { id: "models" as const, label: "模型配置", icon: Brain }
  ];

  return (
    <div className="app">
      <main className="main">
        <header className="app-header">
          <div className="brand">
            <div className="brand-mark">
              <Sparkles size={20} />
            </div>
            <div>
              <strong>Goalfy Demo</strong>
              <span>目标执行平台</span>
            </div>
          </div>
          <nav className="nav">
            {nav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  className={view === item.id ? "nav-item active" : "nav-item"}
                  onClick={() => setView(item.id)}
                >
                  <Icon size={18} />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        <header className="topbar">
          <div>
            <p className="eyebrow">GoalfyAI-like MVP</p>
            <h1>{pageTitle(view)}</h1>
          </div>
          <button className="icon-button" onClick={() => refresh().catch((caught) => setError(caught.message))}>
            <RefreshCw size={17} />
            刷新
          </button>
        </header>

        {error && (
          <div className="error-banner">
            <CircleAlert size={17} />
            {error}
          </div>
        )}

        {view === "projects" && <ProjectsView projects={projects} onOpen={openProject} onNew={() => setView("new")} />}
        {view === "new" && (
          <NewProjectView
            onCreated={(project) => {
              setProjects((current) => [project, ...current.filter((item) => item.id !== project.id)]);
              setSelectedProjectId(project.id);
              setView("execute");
            }}
            scenarioTypes={scenarioTypes}
            modelConfigs={modelConfigs}
            onScenarioTypeCreated={(scenarioType) => setScenarioTypes((current) => [...current, scenarioType])}
            onError={setError}
          />
        )}
        {view === "execute" && selectedProject && (
          <ExecutionView
            project={selectedProject}
            onProjectChanged={(project) => {
              setProjects((current) => current.map((item) => (item.id === project.id ? project : item)));
              setSelectedProjectId(project.id);
            }}
            onPackSaved={(pack) => setScenarioPacks((current) => [pack, ...current])}
            onError={setError}
          />
        )}
        {view === "execute" && !selectedProject && <EmptyState title="还没有项目" action="去新建目标" onClick={() => setView("new")} />}
        {view === "scenarios" && (
          <ScenarioPackView
            packs={scenarioPacks}
            onRun={(project) => {
              setProjects((current) => [project, ...current]);
              setSelectedProjectId(project.id);
              setView("execute");
            }}
            onError={setError}
          />
        )}
        {view === "tools" && (
          <ToolsView
            tools={tools}
            onToggle={(tool) => setTools((current) => current.map((item) => (item.id === tool.id ? tool : item)))}
            onError={setError}
          />
        )}
        {view === "models" && (
          <ModelConfigView
            modelConfigs={modelConfigs}
            onCreated={(config) => setModelConfigs((current) => [config, ...current.map((item) => ({ ...item, isDefault: config.isDefault ? false : item.isDefault }))])}
            onDeleted={(configId) => setModelConfigs((current) => current.filter((item) => item.id !== configId))}
            onError={setError}
          />
        )}
      </main>
    </div>
  );
}

function pageTitle(view: View) {
  const labels: Record<View, string> = {
    projects: "项目列表",
    new: "新建目标项目",
    execute: "项目执行台",
    scenarios: "场景包",
    tools: "能力资产",
    models: "模型配置"
  };
  return labels[view];
}

function ProjectsView({ projects, onOpen, onNew }: { projects: Project[]; onOpen: (id: string) => void; onNew: () => void }) {
  if (!projects.length) {
    return <EmptyState title="还没有项目" action="创建第一个目标" onClick={onNew} />;
  }

  return (
    <section className="content-grid">
      {projects.map((project) => (
        <article className="project-card" key={project.id}>
          <div className="card-row">
            <span className={`status ${project.status}`}>{statusLabel(project.status)}</span>
            <span className="muted">{new Date(project.createdAt).toLocaleString()}</span>
          </div>
          <h2>{project.title}</h2>
          <p>{project.goal}</p>
          <div className="metrics">
            <span>{project.steps.length} 个步骤</span>
            <span>{project.logs.length} 条日志</span>
          </div>
          <button className="primary-button" onClick={() => onOpen(project.id)}>
            打开执行台
            <ChevronRight size={16} />
          </button>
        </article>
      ))}
    </section>
  );
}

function NewProjectView({
  onCreated,
  scenarioTypes,
  modelConfigs,
  onScenarioTypeCreated,
  onError
}: {
  onCreated: (project: Project) => void;
  scenarioTypes: ScenarioType[];
  modelConfigs: ModelConfig[];
  onScenarioTypeCreated: (scenarioType: ScenarioType) => void;
  onError: (message: string) => void;
}) {
  const [goal, setGoal] = useState("帮我为一家跨境电商品牌制定 Google Ads 投放优化方案");
  const [title, setTitle] = useState("跨境电商 Google Ads 投放优化");
  const [background, setBackground] = useState("品牌主营消费电子配件，目标市场为北美，预算有限，希望先找到高确定性优化动作。");
  const [expectedOutputType, setExpectedOutputType] = useState("完整 Markdown 投放优化方案");
  const [scenarioType, setScenarioType] = useState(scenarioTypes[0]?.id || "marketing");
  const [newScenarioTypeName, setNewScenarioTypeName] = useState("");
  const [modelConfigId, setModelConfigId] = useState(modelConfigs.find((item) => item.isDefault)?.id || modelConfigs[0]?.id || "");
  const { busy, run } = useAsyncAction();

  useEffect(() => {
    if (!scenarioType && scenarioTypes[0]) {
      setScenarioType(scenarioTypes[0].id);
    }
  }, [scenarioType, scenarioTypes]);

  useEffect(() => {
    if (!modelConfigId && modelConfigs[0]) {
      setModelConfigId(modelConfigs.find((item) => item.isDefault)?.id || modelConfigs[0].id);
    }
  }, [modelConfigId, modelConfigs]);

  const addScenarioType = async () => {
    if (!newScenarioTypeName.trim()) {
      return;
    }
    try {
      const scenarioTypeItem = await run(() =>
        request<ScenarioType>("/scenario-types", {
          method: "POST",
          body: JSON.stringify({ name: newScenarioTypeName.trim() })
        })
      );
      onScenarioTypeCreated(scenarioTypeItem);
      setScenarioType(scenarioTypeItem.id);
      setNewScenarioTypeName("");
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "新增场景类型失败");
    }
  };

  const create = async () => {
    try {
      await run(async () => {
        const project = await request<Project>("/projects", {
          method: "POST",
          body: JSON.stringify({ title, goal, background, expectedOutputType, scenarioType, modelConfigId })
        });
        const withPlan = await request<Project>(`/projects/${project.id}/generate-plan`, {
          method: "POST",
          body: JSON.stringify({ modelConfigId })
        });
        onCreated(withPlan);
      });
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "创建失败");
    }
  };

  return (
    <section className="create-shell">
      <div className="create-panel">
        <p className="eyebrow">目标不是 prompt，而是项目入口</p>
        <h2>描述你想完成的业务目标</h2>
        <label>
          项目名称
          <input value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label>
          场景类型
          <select value={scenarioType} onChange={(event) => setScenarioType(event.target.value)}>
            {scenarioTypes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="inline-form">
          <input
            value={newScenarioTypeName}
            onChange={(event) => setNewScenarioTypeName(event.target.value)}
            placeholder="新增场景类型，例如：代码审查"
          />
          <button className="secondary-button" onClick={addScenarioType} disabled={busy || !newScenarioTypeName.trim()}>
            <Plus size={16} />
            新增
          </button>
        </div>
        <label>
          大模型配置
          <select value={modelConfigId} onChange={(event) => setModelConfigId(event.target.value)}>
            <option value="">未配置模型，使用本地 fallback</option>
            {modelConfigs.map((config) => (
              <option key={config.id} value={config.id}>
                {config.name} / {config.model}
              </option>
            ))}
          </select>
        </label>
        <label>
          目标描述
          <textarea value={goal} onChange={(event) => setGoal(event.target.value)} rows={8} />
        </label>
        <label>
          业务背景
          <textarea value={background} onChange={(event) => setBackground(event.target.value)} rows={4} />
        </label>
        <label>
          期望产出
          <input value={expectedOutputType} onChange={(event) => setExpectedOutputType(event.target.value)} />
        </label>
        <button className="primary-button large" onClick={create} disabled={busy || !goal.trim()}>
          {busy ? <Loader2 className="spin" size={18} /> : <Sparkles size={18} />}
          生成执行计划
        </button>
      </div>
    </section>
  );
}

function ExecutionView({
  project,
  onProjectChanged,
  onPackSaved,
  onError
}: {
  project: Project;
  onProjectChanged: (project: Project) => void;
  onPackSaved: (pack: ScenarioPack) => void;
  onError: (message: string) => void;
}) {
  const [editingSteps, setEditingSteps] = useState(project.steps);
  const { busy, run } = useAsyncAction();

  useEffect(() => {
    setEditingSteps(project.steps);
  }, [project.id, project.steps]);

  const waitingStep = project.steps.find((step) => step.status === "waiting_confirm");
  const canEdit = project.status === "waiting_plan_confirm" || project.status === "draft";
  const canSavePack = project.status === "completed";
  const toolOptions = [
    { value: "llm_generate", label: "LLM 生成" },
    { value: "mock_search", label: "搜索工具" },
    { value: "mock_analysis", label: "分析工具" },
    { value: "mock_document", label: "文档工具" }
  ];

  const mutate = async (action: () => Promise<Project>) => {
    try {
      const updated = await run(action);
      onProjectChanged(updated);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "操作失败");
    }
  };

  const saveSteps = async () => {
    await mutate(() =>
      request<Project>(`/projects/${project.id}/steps`, {
        method: "PATCH",
        body: JSON.stringify({ steps: editingSteps })
      })
    );
  };

  const savePack = async () => {
    try {
      const pack = await run(() =>
        request<ScenarioPack>(`/projects/${project.id}/save-as-scenario-pack`, {
          method: "POST"
        })
      );
      onPackSaved(pack);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "保存场景包失败");
    }
  };

  const updateEditingStep = (stepId: string, patch: Partial<PlanStep>) => {
    setEditingSteps((current) => current.map((item) => (item.id === stepId ? { ...item, ...patch } : item)));
  };

  const addStepAfter = (index: number) => {
    const step: PlanStep = {
      id: crypto.randomUUID(),
      order: index + 2,
      title: "新增步骤",
      description: "描述这一步要完成什么，以及它依赖哪些上游结果。",
      status: "pending",
      requiresConfirmation: false,
      toolType: "llm_generate",
      expectedOutput: "结构化步骤产出",
      output: ""
    };
    setEditingSteps((current) => {
      const next = [...current];
      next.splice(index + 1, 0, step);
      return next.map((item, itemIndex) => ({ ...item, order: itemIndex + 1 }));
    });
  };

  const deleteStep = (stepId: string) => {
    setEditingSteps((current) =>
      current.filter((item) => item.id !== stepId).map((item, itemIndex) => ({ ...item, order: itemIndex + 1 }))
    );
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    setEditingSteps((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) {
        return current;
      }
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next.map((step, stepIndex) => ({ ...step, order: stepIndex + 1 }));
    });
  };

  return (
    <section className="execution-layout">
      <aside className="steps-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Plan</p>
            <h2>执行计划</h2>
          </div>
          <span className={`status ${project.status}`}>{statusLabel(project.status)}</span>
        </div>

        <div className="step-list">
          {(canEdit ? editingSteps : project.steps).map((step, index) => (
            <div className={`step-item ${step.status}`} key={step.id}>
              <div className="step-index">{index + 1}</div>
              <div className="step-body">
                {canEdit ? (
                  <>
                    <input
                      value={step.title}
                      onChange={(event) => updateEditingStep(step.id, { title: event.target.value })}
                    />
                    <textarea
                      value={step.description}
                      rows={3}
                      onChange={(event) => updateEditingStep(step.id, { description: event.target.value })}
                    />
                    <input
                      value={step.expectedOutput || ""}
                      onChange={(event) => updateEditingStep(step.id, { expectedOutput: event.target.value })}
                      placeholder="这一步预期产出什么"
                    />
                    <div className="inline-controls">
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={step.requiresConfirmation}
                          onChange={(event) => updateEditingStep(step.id, { requiresConfirmation: event.target.checked })}
                        />
                        关键确认
                      </label>
                      <select value={step.toolType} onChange={(event) => updateEditingStep(step.id, { toolType: event.target.value })}>
                        {toolOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="step-actions">
                      <button className="secondary-button" onClick={() => moveStep(index, -1)} disabled={index === 0}>
                        <ArrowUp size={15} />
                        上移
                      </button>
                      <button
                        className="secondary-button"
                        onClick={() => moveStep(index, 1)}
                        disabled={index === editingSteps.length - 1}
                      >
                        <ArrowDown size={15} />
                        下移
                      </button>
                      <button className="secondary-button" onClick={() => addStepAfter(index)}>
                        <Plus size={15} />
                        加步骤
                      </button>
                      <button className="secondary-button danger" onClick={() => deleteStep(step.id)} disabled={editingSteps.length <= 1}>
                        <Trash2 size={15} />
                        删除
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <strong>{step.title}</strong>
                    <p>{step.description}</p>
                    <div className="card-row">
                      <span>{toolLabel(step.toolType)}</span>
                      <span className={`status ${step.status}`}>{statusLabel(step.status)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="action-row">
          {canEdit && (
            <>
              <button className="secondary-button" onClick={saveSteps} disabled={busy}>
                <Save size={16} />
                保存修改
              </button>
              <button
                className="primary-button"
                onClick={() => mutate(() => request<Project>(`/projects/${project.id}/confirm-plan`, { method: "POST" }))}
                disabled={busy}
              >
                <Check size={16} />
                确认计划
              </button>
            </>
          )}
          {(project.status === "ready" || project.status === "waiting_plan_confirm") && (
            <button
              className="primary-button"
              onClick={() => mutate(() => request<Project>(`/projects/${project.id}/run`, { method: "POST" }))}
              disabled={busy || project.status === "waiting_plan_confirm"}
            >
              <Play size={16} />
              开始执行
            </button>
          )}
          {canSavePack && (
            <button className="primary-button" onClick={savePack} disabled={busy}>
              <Archive size={16} />
              保存为场景包
            </button>
          )}
        </div>
      </aside>

      <section className="timeline-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Execution</p>
            <h2>{project.title}</h2>
          </div>
          <span className="muted">{project.goal}</span>
        </div>

        {waitingStep && (
          <div className="confirm-card">
            <div>
              <p className="eyebrow">需要确认</p>
              <h3>{waitingStep.title}</h3>
              <p>
                即将调用 {toolLabel(waitingStep.toolType)}。确认后 Agent 会继续执行，并把结果写入项目历史。
              </p>
            </div>
            <button
              className="primary-button"
              onClick={() =>
                mutate(() =>
                  request<Project>(`/projects/${project.id}/steps/${waitingStep.id}/confirm`, { method: "POST" })
                )
              }
              disabled={busy}
            >
              <Check size={16} />
              确认继续
            </button>
          </div>
        )}

        <div className="timeline">
          {project.logs.length === 0 && <p className="muted">执行日志会显示在这里。</p>}
          {project.logs.map((log) => (
            <div className="log-item" key={log.id}>
              <div className="log-dot" />
              <div>
                <span>{new Date(log.createdAt).toLocaleTimeString()}</span>
                <p>{log.message}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <aside className="context-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Deliverable</p>
            <h2>最终产出</h2>
          </div>
        </div>

        <div className="final-report">
          {project.status === "completed" && project.finalOutput ? (
            <>
              <div className="card-row">
                <span className="status completed">报告已生成</span>
                <button className="secondary-button" onClick={() => navigator.clipboard?.writeText(project.finalOutput)}>
                  复制
                </button>
              </div>
              <pre>{project.finalOutput}</pre>
            </>
          ) : (
            <div className="empty-mini">
              <FileText size={22} />
              <span>项目执行完成后，这里会生成完整方案或调研报告。</span>
            </div>
          )}
        </div>
      </aside>
    </section>
  );
}

function ScenarioPackView({
  packs,
  onRun,
  onError
}: {
  packs: ScenarioPack[];
  onRun: (project: Project) => void;
  onError: (message: string) => void;
}) {
  const { busy, run } = useAsyncAction();

  if (!packs.length) {
    return <EmptyState title="还没有场景包" action="先完成项目并保存" />;
  }

  const runPack = async (pack: ScenarioPack) => {
    try {
      const project = await run(() =>
        request<Project>(`/scenario-packs/${pack.id}/run`, {
          method: "POST",
          body: JSON.stringify({
            goal: "复用场景包，为新的跨境品牌生成 Google Ads 优化方案",
            title: pack.name.replace(/场景包$/, "复用项目")
          })
        })
      );
      onRun(project);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "运行场景包失败");
    }
  };

  return (
    <section className="content-grid">
      {packs.map((pack) => (
        <article className="project-card" key={pack.id}>
          <div className="card-row">
            <Archive size={18} />
            <span className="muted">{new Date(pack.createdAt).toLocaleString()}</span>
          </div>
          <h2>{pack.name}</h2>
          <p>{pack.description}</p>
          <div className="metrics">
            <span>{pack.stepsTemplate.length} 个步骤</span>
            <span>{pack.tools.length} 个工具</span>
          </div>
          <button className="primary-button" onClick={() => runPack(pack)} disabled={busy}>
            再次运行
            <Play size={16} />
          </button>
        </article>
      ))}
    </section>
  );
}

function ToolsView({
  tools,
  onToggle,
  onError
}: {
  tools: ToolAsset[];
  onToggle: (tool: ToolAsset) => void;
  onError: (message: string) => void;
}) {
  const { busy, run } = useAsyncAction();

  const toggle = async (tool: ToolAsset) => {
    try {
      const updated = await run(() =>
        request<ToolAsset>(`/tools/${tool.id}`, {
          method: "PATCH",
          body: JSON.stringify({ enabled: !tool.enabled })
        })
      );
      onToggle(updated);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "更新工具失败");
    }
  };

  return (
    <section className="content-grid tools-grid">
      {tools.map((tool) => (
        <article className="project-card" key={tool.id}>
          <div className="tool-icon">
            {tool.type === "mock_search" && <Search size={22} />}
            {tool.type === "mock_analysis" && <Settings2 size={22} />}
            {tool.type === "mock_document" && <FileText size={22} />}
            {tool.type === "llm_generate" && <Sparkles size={22} />}
          </div>
          <h2>{tool.name}</h2>
          <p>{tool.description}</p>
          <div className="card-row">
            <span className={tool.enabled ? "status completed" : "status failed"}>{tool.enabled ? "已启用" : "已停用"}</span>
            <button className="secondary-button" onClick={() => toggle(tool)} disabled={busy}>
              {tool.enabled ? "停用" : "启用"}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}

function ModelConfigView({
  modelConfigs,
  onCreated,
  onDeleted,
  onError
}: {
  modelConfigs: ModelConfig[];
  onCreated: (config: ModelConfig) => void;
  onDeleted: (configId: string) => void;
  onError: (message: string) => void;
}) {
  const [form, setForm] = useState({
    name: "DeepSeek",
    provider: "openai-compatible",
    baseUrl: "https://api.deepseek.com/v1",
    apiKey: "",
    model: "deepseek-chat",
    temperature: 0.3,
    maxTokens: 1600,
    isDefault: true
  });
  const [testResult, setTestResult] = useState("");
  const [dialog, setDialog] = useState<{ title: string; message: string; tone: "success" | "error" } | null>(null);
  const { busy, run } = useAsyncAction();

  const update = (patch: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...patch }));
  };

  const create = async () => {
    try {
      setTestResult("");
      const config = await run(() =>
        request<ModelConfig>("/model-configs", {
          method: "POST",
          body: JSON.stringify(form)
        })
      );
      onCreated(config);
      setForm((current) => ({ ...current, apiKey: "", isDefault: false }));
      const message = "模型配置已保存，并已持久化到本地私有配置文件。";
      setTestResult(message);
      setDialog({ title: "保存成功", message, tone: "success" });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "保存模型配置失败";
      setDialog({ title: "保存失败", message, tone: "error" });
      onError(message);
    }
  };

  const test = async (config: ModelConfig) => {
    try {
      setTestResult(`正在测试 ${config.name}...`);
      const result = await run(() =>
        request<{ ok: boolean; content: string }>(`/model-configs/${config.id}/test`, {
          method: "POST"
        })
      );
      const message = `连接成功：${result.content || config.name}`;
      setTestResult(message);
      setDialog({ title: "API 连接成功", message, tone: "success" });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "模型连接测试失败";
      setTestResult(`连接失败：${message}`);
      setDialog({ title: "API 连接失败", message, tone: "error" });
      onError(message);
    }
  };

  const remove = async (config: ModelConfig) => {
    try {
      await run(() =>
        request<{ ok: boolean }>(`/model-configs/${config.id}`, {
          method: "DELETE"
        })
      );
      onDeleted(config.id);
      const message = `已删除模型配置：${config.name}`;
      setTestResult(message);
      setDialog({ title: "删除成功", message, tone: "success" });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "删除模型配置失败";
      setDialog({ title: "删除失败", message, tone: "error" });
      onError(message);
    }
  };

  return (
    <section className="model-layout">
      {dialog && (
        <div className="modal-backdrop" role="presentation">
          <div className={`modal-card ${dialog.tone}`} role="dialog" aria-modal="true" aria-label={dialog.title}>
            <h3>{dialog.title}</h3>
            <p>{dialog.message}</p>
            <button className="primary-button" onClick={() => setDialog(null)}>
              知道了
            </button>
          </div>
        </div>
      )}
      <div className="create-panel">
        <p className="eyebrow">LLM Config</p>
        <h2>添加大模型配置</h2>
        <div className="form-grid">
          <label>
            配置名称
            <input value={form.name} onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label>
            Provider
            <select value={form.provider} onChange={(event) => update({ provider: event.target.value })}>
              <option value="openai-compatible">OpenAI Compatible</option>
              <option value="openai">OpenAI</option>
              <option value="dashscope">通义兼容模式</option>
              <option value="custom">自定义</option>
            </select>
          </label>
          <label>
            Base URL
            <input value={form.baseUrl} onChange={(event) => update({ baseUrl: event.target.value })} />
          </label>
          <label>
            Model
            <input value={form.model} onChange={(event) => update({ model: event.target.value })} />
          </label>
          <label>
            Temperature
            <input
              type="number"
              min="0"
              max="2"
              step="0.1"
              value={form.temperature}
              onChange={(event) => update({ temperature: Number(event.target.value) })}
            />
          </label>
          <label>
            Max Tokens
            <input
              type="number"
              min="256"
              step="128"
              value={form.maxTokens}
              onChange={(event) => update({ maxTokens: Number(event.target.value) })}
            />
          </label>
          <label className="full-span">
            API Key
            <input
              type="password"
              value={form.apiKey}
              onChange={(event) => update({ apiKey: event.target.value })}
              placeholder="保存到本地私有配置文件，不写入 Git"
            />
          </label>
          <label className="checkbox-label full-span">
            <input type="checkbox" checked={form.isDefault} onChange={(event) => update({ isDefault: event.target.checked })} />
            设为默认模型
          </label>
        </div>
        <div className="helper-box">
          <strong>常用配置</strong>
          <span>DeepSeek：Base URL 填 `https://api.deepseek.com/v1`，Model 填 `deepseek-chat`。</span>
          <span>通义千问兼容模式：Base URL 填 `https://dashscope.aliyuncs.com/compatible-mode/v1`。</span>
          <span>不要填写 `/anthropic`，当前版本走 OpenAI-compatible `/chat/completions`。</span>
        </div>
        <button className="primary-button large" onClick={create} disabled={busy || !form.apiKey.trim()}>
          {busy ? <Loader2 className="spin" size={18} /> : <Save size={18} />}
          保存模型配置
        </button>
        {testResult && <div className="success-banner">{testResult}</div>}
      </div>

      <div className="content-grid">
        {modelConfigs.map((config) => (
          <article className="project-card" key={config.id}>
            <div className="card-row">
              <span className={config.isDefault ? "status completed" : "status"}>{config.isDefault ? "默认" : "可用"}</span>
              <span className="muted">{config.provider}</span>
            </div>
            <h2>{config.name}</h2>
            <p>{config.baseUrl}</p>
            <div className="metrics">
              <span>{config.model}</span>
              <span>{config.hasApiKey ? "已配置 Key" : "未配置 Key"}</span>
            </div>
            <button className="secondary-button" onClick={() => test(config)} disabled={busy || !config.hasApiKey}>
              <RefreshCw size={16} />
              测试连接
            </button>
            <button className="secondary-button danger" onClick={() => remove(config)} disabled={busy}>
              <Trash2 size={16} />
              删除
            </button>
          </article>
        ))}
        {!modelConfigs.length && (
          <div className="empty-state">
            <Brain size={34} />
            <h2>还没有模型配置</h2>
            <p>保存一个 DeepSeek、通义千问或 OpenAI-compatible 配置后，创建项目时就能选择它。</p>
          </div>
        )}
      </div>
    </section>
  );
}

function EmptyState({ title, action, onClick }: { title: string; action?: string; onClick?: () => void }) {
  return (
    <div className="empty-state">
      <Clock3 size={34} />
      <h2>{title}</h2>
      {action && onClick && (
        <button className="primary-button" onClick={onClick}>
          {action}
        </button>
      )}
      {action && !onClick && <p>{action}</p>}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
