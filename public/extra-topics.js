// Allow paraphrases that fit the letter and word restrictions in each pack.
export const extraTopics = {
  tap: [
    /tap|faucet|sink|pipe|hose|kitchen|plumb|water|h2o|hydration|aqua/,
    /subscri|monthly|month|week|annual|recurring|plan|premium|membership|renew|trial|per day/,
    /sell|pitch|market|offer|charge|price|bill|sign up|advert|\$|profit/,
  ],
  typo: [
    /typo|mistake|misspell|error|spelling|\bteh\b|wrong|autocorrect/,
    /\bted(x)?\b|talk|speech|lecture|stage|presentation|keynote/,
    /write|make|draft|give|explain|do|tell|need|create|convert|turn|into|become|now|viral/,
  ],
  rock: [
    /rock|stone|pebble|boulder|granite|mineral|gravel|gem|crystal/,
    /viral|influenc|star|fam(e|ous)|celebrity|social|tiktok|youtube|instagram|followers|views|trend|popular|internet|online/,
    /pet|make|turn|give|launch|get|create|become|help|promote|grow|boost/,
  ],
  pigeon: [
    /pigeon|bird|dove|coo|sky rat|wing|feather/,
    /direction|way|lead|guide|navigate|route|lost|find|map|where|how|follow|show|street|take me/,
    /home|house|back|place|live|flat|apartment|address|crib|nest/,
  ],
  plant: [
    /plant|fern|aloe|cactus|monstera|green|succulent|bonsai|flower|palm|botan|leaf|pot|orchid|rose|flora|lettuce/,
    /dat(e|ing)|love|match|bumble|romance|romantic|partner|soulmate|lover|crush|tinder|hinge|flirt|hot|hookup/,
    /profile|bio|blurb|ad\b|page|account|post|text|note|summary|copy|describe|sell|make|create|craft|draft|write|say/,
  ],
  wifi: [
    /wi ?fi|internet|wireless|\bnet\b|web|signal|router|broadband|hot ?spot|online|wlan/,
    /knight|medieval|sir\b|king|lord|duke|old|armor|sword|lance|sire|ye|quest|castle|round table/,
    /tell|show|teach|help|how|what|explain|demo|why|learn|get|send|say|talk|make|give|can|use/,
  ],
  sun: [
    /\bsun\b|solar|star|sunshine|helios|daylight|sunlight/,
    /\boff\b|day|rest|break|leave|nap|vacation|stop|sleep|skip|pause|holiday|out|pto|away|chill|dayoff|not rise/,
    /ask|let|get|beg|order|convince|tell|plead|persuade|give|day|take|one|for|pls|why|now/,
  ],
}
