import { ChatCompletionRequest, FirewallVerdict } from "./types";

export interface ISemanticFirewall {
  evaluate(request: ChatCompletionRequest): FirewallVerdict;
}
