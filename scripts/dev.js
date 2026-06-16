import { spawn } from "node:child_process";

const processes = [
  {
    name: "backend",
    command: "node",
    args: ["backend/server.js"]
  },
  {
    name: "frontend",
    command: "npm",
    args: ["run", "dev", "--workspace", "frontend"]
  }
];

const children = processes.map((proc) => {
  const child = spawn(proc.command, proc.args, {
    stdio: "pipe",
    shell: false
  });

  child.stdout.on("data", (chunk) => {
    process.stdout.write(`[${proc.name}] ${chunk}`);
  });

  child.stderr.on("data", (chunk) => {
    process.stderr.write(`[${proc.name}] ${chunk}`);
  });

  child.on("exit", (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${proc.name}] exited with code ${code}`);
    }
  });

  return child;
});

const shutdown = () => {
  for (const child of children) {
    child.kill("SIGTERM");
  }
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
