type LocalCallSession = {
  callId: string;
  offer?: unknown;
  answer?: unknown;
  callerCandidates?: unknown[];
  receiverCandidates?: unknown[];
};

export function localCallSignals(session: LocalCallSession) {
  const signals: Array<{ id: string; signal_type: string; payload: unknown }> = [];
  if (session.offer) {
    signals.push({ id: `${session.callId}:offer`, signal_type: 'OFFER', payload: session.offer });
  }
  if (session.answer) {
    signals.push({ id: `${session.callId}:answer`, signal_type: 'ANSWER', payload: session.answer });
  }
  for (const [isCaller, candidates] of [
    [true, session.callerCandidates || []],
    [false, session.receiverCandidates || []],
  ] as const) {
    candidates.forEach((candidate, index) => {
      signals.push({
        id: `${session.callId}:${isCaller ? 'caller' : 'receiver'}:${index}`,
        signal_type: 'CANDIDATE',
        payload: { candidate, isCaller },
      });
    });
  }
  return signals;
}
