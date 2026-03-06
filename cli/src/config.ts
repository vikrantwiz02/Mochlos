import Conf from "conf";

interface MochlosConfig {
  apiUrl: string;
  token: string;
}

const store = new Conf<MochlosConfig>({
  projectName: "mochlos",
  defaults: {
    apiUrl: "http://localhost:8000",
    token: "",
  },
});

export function getConfig(): MochlosConfig {
  return {
    apiUrl: store.get("apiUrl"),
    token: store.get("token"),
  };
}

export function setConfig<K extends keyof MochlosConfig>(
  key: K,
  value: MochlosConfig[K]
): void {
  store.set(key, value);
}
