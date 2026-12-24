export type AiPostTestSender = 'control' | 'gpt' | 'gemini';

export type AiPostTestMode = 'manual' | 'scheduled';

export type AiPostTestPayload = {
  test_id: string;
  sender: AiPostTestSender;
  mode: AiPostTestMode;
  message: string;
};

export type AiPostTestReceiptRow = {
  test_id: string;
  received_at: string;
  payload: AiPostTestPayload;
};

export type AiPostTestReceiptItem = {
  test_id: string;
  received_at_jst: string;
  received_at_iso: string;
  payload: AiPostTestPayload;
};
