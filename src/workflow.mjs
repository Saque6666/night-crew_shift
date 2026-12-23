import {
  AgentWorkflowRunner, EchoModelProvider, OmegaRuntime, ProviderRegistry, createProviderFromModel,
  ToolRegistry, agentStep, defineWorkflow, inputStep, outputStep, toolStep,
} from "@future-agi/omega-core";
import { createCrew, reporterSpec } from "./agents.mjs";

/** One work cycle as an Omega workflow:
 *  input → Scout → Fixer → Auditor → Reporter (agent) → output.
 *  Omega checkpoints after every superstep; our saver writes each checkpoint
 *  to disk before the next step starts, so a killed process resumes from the
 *  last completed step without repeating finished work (cookbook 39 pattern). */
export function buildCycle(ctx) {
  const { config, logger, state } = ctx;
  let model = new EchoModelProvider(); // free, offline, no API key needed
  if (config.liveModel) {
    try { model = createProviderFromModel(config.liveModel); logger.log("Omega", `Reporter using live model ${config.liveModel}`); }
    catch (e) { logger.log("Omega", `live model ${config.liveModel} unavailable (${e.message}); Reporter falls back to echo`); }
  }
  const crew = createCrew(ctx);
  const spec = reporterSpec(model.id);

  const workflow = defineWorkflow({
    id: "night-shift-cycle",
    name: "Night Shift work cycle",
    steps: [
      inputStep(),
      toolStep("scout", "scout", { arguments: { cycle: "{{input.cycle}}" }, retry: { maxAttempts: 2, backoffMs: 1000 } }),
      toolStep("fixer", "fixer", { arguments: { scout: "{{nodes.scout.content}}" } }),
      toolStep("auditor", "auditor", { arguments: { scout: "{{nodes.scout.content}}", fixer: "{{nodes.fixer.content}}" } }),
      agentStep("reporter", spec, {
        input: "Morning report facts: cycle {{input.cycle}}; outdated packages: {{nodes.scout.content.outdated}}; "
          + "tech-debt markers: {{nodes.scout.content.techDebt}}; safe fixes prepared: {{nodes.fixer.content.safeCount}}; "
          + "held back: {{nodes.fixer.content.heldBack}}; tests: {{nodes.auditor.content.tests}}; "
          + "quality gate: {{nodes.auditor.content.qualityGate}}.",
      }),
      outputStep("final", { inputFrom: "nodes.reporter.content" }),
    ],
  }).workflow;

  const tools = new ToolRegistry();
  for (const t of Object.values(crew)) tools.register(t);
  const runtime = new OmegaRuntime({ tools, providers: new ProviderRegistry().register(model) });

  const onEvent = (event) => {
    if (event.kind !== "workflow.checkpointed") return;
    state.saveOmegaCheckpoint(event.workflowRunId, event.checkpoint);
    if (state.data.currentCycle) {
      state.data.currentCycle.completedSteps = event.checkpoint.completedNodeIds ?? state.data.currentCycle.completedSteps;
      state.save();
    }
    logger.log("Omega", `checkpoint saved (phase=${event.checkpoint.phase}, superstep=${event.checkpoint.superstep}, next=${(event.checkpoint.nextNodeIds ?? []).join(",") || "none"})`);
  };

  const runner = new AgentWorkflowRunner({ runtime, agents: [spec], onEvent });
  return { workflow, runner };
}
