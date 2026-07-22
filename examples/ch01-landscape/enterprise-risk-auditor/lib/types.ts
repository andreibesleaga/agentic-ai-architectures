import { BaseMessage } from '@langchain/core/messages';

export interface VendorRiskState {
  messages: BaseMessage[];
  vendorUrl: string;
  vendorName: string;
  securityData?: string;
  breachNews?: string;
  complianceGaps: string[];
  riskScore: number;
  status:
    | 'scanning'
    | 'rag_check'
    | 'analyzing'
    | 'awaiting_approval'
    | 'complete'
    | 'rejected'
    | 'error';
  approved?: boolean;
}
