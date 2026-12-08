/** One-line, plain-language explanations for the Pre-Flight cells, for people new to crypto. */
export const EXPLAIN: Record<string, { title: string; text: string }> = {
  authority: {
    title: 'Authority',
    text: 'Whether anyone still has special powers over the token: printing more, freezing wallets, taking tokens, charging fees or pausing trading. "Revoked" means nobody can.',
  },
  holders: {
    title: 'Top 10',
    text: 'How much of all tokens the 10 biggest wallets own, not counting trading pools. The higher it is, the more a few people can move the price by selling.',
  },
  creator: {
    title: 'Creator',
    text: 'How much the wallet that made the token still owns. A large share means the creator can push the price down by selling.',
  },
  liquidity: {
    title: 'Liquidity',
    text: 'The money sitting in the trading pool that buyers and sellers trade against. Little liquidity means even small trades move the price a lot.',
  },
  age: {
    title: 'Pool age',
    text: 'How long the token has been trading. Very new tokens swing hard and many lose most of their value in the first hours or days.',
  },
  gt: {
    title: 'GT score',
    text: "CoinGecko's own 0–100 rating, built from pool size, trading activity, age, project info and how holders are spread. Higher is generally healthier.",
  },
}
