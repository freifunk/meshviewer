import { h, VNode } from "snabbdom";
import { NodeWarningRule } from "../config_default.js";
import { Node } from "../utils/node.js";

function warningState(node: Node, rule: NodeWarningRule): "affected" | "unaffected" | "unknown" | undefined {
  if (!node.model || !rule.models.includes(node.model)) return undefined;

  const firmware = node.firmware?.[rule.firmwareField ?? "base"];
  const prefix = rule.firmwarePrefix ?? "gluon-v";
  if (!Array.isArray(rule.affectedVersions) || typeof firmware !== "string" || !firmware.startsWith(prefix)) {
    return "unknown";
  }

  const version = /^(\d+)\.(\d+)(?=$|[.+-])/.exec(firmware.slice(prefix.length));
  if (!version) return "unknown";
  return rule.affectedVersions.includes(`${version[1]}.${version[2]}`) ? "affected" : "unaffected";
}

export function nodeWarningRules(node: Node, rules: NodeWarningRule[]): VNode[] {
  return rules.flatMap((rule) => {
    const state = warningState(node, rule);
    if (state === undefined || state === "unaffected") return [];
    const text = state === "affected" ? rule.text : rule.unknownText;
    if (typeof text !== "string" || !text.trim()) return [];
    const severity = state === "affected" ? rule.severity : "warning";
    return [
      h("div", { props: { className: severity === "error" ? "eol" : "deprecated" } }, [
        h("div", { props: { innerHTML: text } }),
      ]),
    ];
  });
}
