import next from "eslint-config-next";
const config = [
  ...next,
  { ignores: [".next/**", "node_modules/**", "artifacts/**", "extension/**", "public/**"] },
  { rules: { "react/no-unescaped-entities": "off", "@next/next/no-img-element": "off", "react-hooks/set-state-in-effect": "off", "react-hooks/purity": "off" } },
];
export default config;
