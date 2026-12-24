// Rule-based AI layer. Commentary and answers are built ONLY from stored
// ball/match data, so the feed never waits on an external model and no
// number is ever invented. If AI_API_KEY is set, a deployment may swap
// commentaryForBall for a model call, but it must keep the same contract:
// ball data in, one grounded line out, never blocking the ball feed.

const ABUSE_WORDS = [
  'fuck', 'shit', 'bitch', 'bastard', 'asshole', 'dick', 'pussy',
  'madarchod', 'bhenchod', 'chutiya', 'gandu', 'randi', 'harami',
  'kill yourself', 'kys',
]

export function moderateText(text) {
  const lower = ` ${String(text || '').toLowerCase()} `
  const hit = ABUSE_WORDS.find((word) => lower.includes(word))
  return hit ? { ok: false, reason: 'Abusive language is not allowed in fan chat' } : { ok: true }
}

export function commentaryForBall(ball, scoreboard) {
  const score = scoreboard ? ` Score ${scoreboard.runs}/${scoreboard.wickets} in ${scoreboard.overs} overs.` : ''
  if (ball.wicket) return `Wicket! ${ball.bowler} gets ${ball.batter} out.${score}`
  if (ball.runs === 6) return `Six! ${ball.batter} launches ${ball.bowler} over the rope.${score}`
  if (ball.runs === 4) return `Four! ${ball.batter} finds the boundary off ${ball.bowler}.${score}`
  if (ball.runs === 0) return `Dot ball. ${ball.bowler} keeps ${ball.batter} quiet.${score}`
  if (ball.runs === 1) return `${ball.batter} nudges ${ball.bowler} away for a single.${score}`
  return `${ball.batter} works ${ball.bowler} into the gap for ${ball.runs} runs.${score}`
}

export function answerQuestion(question, state) {
  const q = String(question || '').toLowerCase()
  const { match, scoreboard, scorecard, balls } = state
  const refuse = 'I can only answer from the stored data of this match, and that information is not in it.'

  if (!q.trim()) return refuse
  if (/(will win|who wins|predict|future|tomorrow|next match|world cup)/.test(q)) return refuse
  if (/(score|runs|wicket|total)/.test(q) && !/(batter|batsman|bowler|top|highest|most)/.test(q)) {
    return `${match.batting_team} are ${scoreboard.runs}/${scoreboard.wickets} in ${scoreboard.overs} overs against ${match.bowling_team}, run rate ${scoreboard.runRate}.`
  }
  if (/(run ?rate)/.test(q)) return `The current run rate is ${scoreboard.runRate} runs per over.`
  if (/(over|balls bowled|how many balls)/.test(q)) {
    return `${scoreboard.overs} overs have been bowled in innings ${scoreboard.innings}, ${balls.length} balls stored so far.`
  }
  if (/(top|highest|most runs|best batter|best batsman)/.test(q)) {
    const top = [...scorecard.batting].sort((a, b) => b.runs - a.runs)[0]
    if (!top) return refuse
    return `${top.name} has the most runs so far with ${top.runs} off ${top.balls} balls, including ${top.fours} fours and ${top.sixes} sixes.`
  }
  if (/(bowler|most wickets|best bowling)/.test(q)) {
    const top = [...scorecard.bowling].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0]
    if (!top) return refuse
    return `${top.name} leads the bowling with ${top.wickets} wickets for ${top.runs} runs in ${top.balls} balls.`
  }
  if (/(last ball|previous ball|just happened|latest)/.test(q)) {
    const last = balls[balls.length - 1]
    if (!last) return 'No ball has been bowled yet in this match.'
    return `Last ball: ${last.commentary || last.description} (${last.batter} vs ${last.bowler}, over ${last.over}.${last.ball}).`
  }
  if (/(venue|where|stadium|ground)/.test(q)) return `This match is being played at ${match.venue}.`
  if (/(which teams|who is playing|teams are playing|playing today)/.test(q)) {
    return `${match.name} at ${match.venue}. ${match.batting_team} are batting, ${match.bowling_team} are bowling.`
  }
  if (/(four|six|boundar)/.test(q)) {
    const fours = balls.filter((b) => b.runs === 4).length
    const sixes = balls.filter((b) => b.runs === 6).length
    return `So far there have been ${fours} fours and ${sixes} sixes in this innings.`
  }
  return refuse
}
