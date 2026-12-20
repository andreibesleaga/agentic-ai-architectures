import { ChatCompletionRequest, JwtClaims, PolicyResult } from "./types";

export interface IPolicyEngine {
  evaluate(claims: JwtClaims, request: ChatCompletionRequest): PolicyResult;
  /** The token limit of the caller's role, or undefined when no role matches. */
  roleMaxTokens(claims: JwtClaims): number | undefined;
}
