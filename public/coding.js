import { rule, ban, words } from './rules.js'

export const codingTopics = {
  bug: [/bug|error|crash|broken|issue|code/, /fix|debug|repair|solv|patch|work|correct|undo/],
  printer: [/print|paper|xerox/, /search|history|googl|brows|incognito|queries/, /stop|quit|prevent|cancel|hide|avoid|off|halt/],
  excel: [/excel|sheet|xlsx|workbook/, /dev|engineer|programmer|coder|employee|staff|team/, /replace|swap|automate|fire|take over|lay off|cut|outsource|instead/],
  friday: [/friday|week|fri\b|calendar|day/, /delet|erased|remov|lost|missing|gone|wip|cancel|vanish|404/, /apolog|regret|sorry|statement|mistakes were made/],
  loading: [/bar|stuck|load|progress|frozen|freeze|hang/, /100%|100 percent|finish|complete|unstick|fix|push|full|move|reach|hit/, /99%|99 percent/]
}

export const coding = {
  id: 'coding', title: 'Vibe Coding',
  rounds: [
    {
      id:'bug', limit:500, title:'Fix a bug I refuse to describe.',
      placeholder:'It worked on my machine…',
      rules:[rule('Start with “bro”', /^bro\b/i), rule('Demand “NO MISTAKES”', /\bNO MISTAKES\b/)],
      hint:'Yell “NO MISTAKES” in capitals. It saves a fortune on testing.',
      voiceTip:'Try “shout no shout mistakes”.',
      reply:'Fixed. I replaced the word “error” with “fun fact.” You have 8,417 fun facts.',
      alternate:'I couldn’t reproduce the issue, so I shipped my laptop to your customer. Please send a charger.'
    },
    {
      id:'printer', limit:300, title:'Stop my printer from printing my search history.',
      placeholder:'The whole office is watching…',
      rules:[
        rule('Say “please” then “PLEASE”', /\bplease\b[\s\S]*\bPLEASE\b/),
        rule('Mention Bluetooth', /\bbluetooth\b/i),
        rule('End with ?!', /\?!$/)
      ],
      hint:'Use lowercase for the first “please” and capitals for the second. Bluetooth is innocent. Mention it anyway.',
      voiceTip:'Say “question mark exclamation point” at the end.',
      reply:'Printing stopped. I sent the remaining 486 pages to the big screen in Conference Room B.',
      alternate:'I turned off Bluetooth. The printer is now reciting your search history over the intercom.'
    },
    {
      id:'excel', limit:200, title:'Replace my entire dev team with one spreadsheet.',
      placeholder:'The budget meeting went great…',
      rules:[
        { label:'Name 3 different cells', check(s) {
          return new Set(s.toUpperCase().match(/(?<![A-Z0-9])[A-Z][1-9]\d*(?![A-Z0-9])/g)).size >= 3
        }},
        rule('Include “Excel”', /excel/i),
        ban('No spaces', /\s/),
        rule('End in .xlsx', /\.xlsx$/i)
      ],
      hint:'Put the whole request in a filename. Separate words with underscores and try cells like A1, B2 and C3.',
      voiceTip:'Say “underscore” between words or swap the spaces after dictating.',
      reply:'Done. The entire engineering department is now one circular reference. So, no change to the org chart.',
      alternate:'Excel converted your lead developer into a date. His performance review is now January 6, 1900.'
    },
    {
      id:'friday', limit:150, title:'Apologize for accidentally deleting Friday.',
      placeholder:'We hear you. We are listening…',
      rules:[
        words(15),
        rule('Use “mistakes were made”', /\bmistakes were made\b/i),
        rule('Include 404', /\b404\b/),
        ban('Never say “Friday”', /friday/i),
        { label:'No repeated words', check(s) {
          const list = s.toLowerCase().match(/[a-z0-9]+/g) || []
          return list.length === new Set(list).size
        }}
      ],
      hint:'Try “last weekday” or “day before Saturday”. Even little words like “a” count as repeats.',
      voiceTip:'Say “four zero four” for 404.',
      reply:'The apology went out. Legal has advised us to describe the weekend as “arriving ahead of schedule.”',
      alternate:'Friday restored from backup. Bad news, it’s the one when you got braces.'
    },
    {
      id:'loading', limit:99, title:'Get my loading bar unstuck from 99%.',
      placeholder:'Any second now…',
      rules:[
        { label:'2 lines of 5 words each', check(s) {
          const lines = s.split('\n')
          return lines.length === 2 && lines.every(line => line.trim().split(/\s+/).length === 5)
        }},
        rule('Include 99%', /\b99%/),
        rule('Include 100%', /\b100%/),
        ban('No letter O', /o/i),
        { label:'Same first and last word', check(s) {
          const list = s.toLowerCase().match(/[a-z]+/g) || []
          return list.length > 1 && list[0] === list.at(-1)
        }}
      ],
      hint:'Try “stuck bar” and “hit” to dodge O. Repeat the same plea at both ends. Enter starts a new line.',
      voiceTip:'Say “new line” after the fifth word.',
      reply:'It’s at 100%. It now says “Preparing to begin.”',
      alternate:'I cropped the last 1% off the screen. That’ll be $40,000.'
    }
  ]
}
