/** Random single-cycle derangement: nobody draws themselves, and it's one big loop. */
export function drawNames(participantIds) {
  const order = [...participantIds];
  for (let i = order.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((giver, i) => [giver, order[(i + 1) % order.length]]);
}
