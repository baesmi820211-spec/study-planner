import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true }, // @/* → src/*
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
