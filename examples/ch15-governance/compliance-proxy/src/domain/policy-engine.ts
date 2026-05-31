import { ChatCompletionRequest, JwtClaims, PolicyResult } from "./types";

export interface IPolicyEngine {
  evaluate(claims: JwtClaims, request: ChatCompletionRequest): PolicyResult;
}
