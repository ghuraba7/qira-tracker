export async function flushOutbox({ pending, acknowledge, cloud, limit = 50 }) {
  const records = await pending(limit);
  for (const record of records) {
    const { seq, status, attempts, ...operation } = record;
    const response = await cloud('qira_accept_operation', { operation });
    if (response?.op_id !== operation.op_id) throw new Error('Pengesahan outbox tidak sepadan.');
    await acknowledge(seq, operation.op_id);
  }
  return records.length;
}
