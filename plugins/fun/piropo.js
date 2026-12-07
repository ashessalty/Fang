// Self-contained pickup lines (the legacy version read them from a language file).
const PIROPOS = [
  'Are you a magician? Because whenever I look at you, everyone else disappears.',
  'Do you have a map? I keep getting lost in your eyes.',
  'Are you made of copper and tellurium? Because you are Cu-Te.',
  'If you were a vegetable, you would be a cute-cumber.',
  'Are you a parking ticket? Because you have fine written all over you.',
  'Is your name Google? Because you have everything I have been searching for.',
  'Are you a time traveler? Because I see you in my future.',
  'Do you believe in love at first sight, or should I walk by again?',
  'I must be a snowflake, because I have fallen for you.',
  'Are you a camera? Because every time I look at you, I smile.',
  'I was going to say something clever, but then I saw you and forgot every word.',
  'If beauty were time, you would be an eternity.',
  'Are you Wi-Fi? Because I am feeling a connection.',
  'Do you like science? Because I have got great chemistry with you.',
  'Are you a star? Because you light up my whole world.',
  'Somebody call the police, because stealing my heart like that is a crime.',
  'If you were a book, you would be a bestseller.',
  'I would say God bless you, but it looks like He already did.',
]

export default {
  name: 'piropo', commands: ['piropo', 'pickupline'], category: 'fun', cooldown: 3,
  description: 'Send a random pickup line',
  async run(ctx) {
    const line = PIROPOS[Math.floor(Math.random() * PIROPOS.length)]
    await ctx.reply(`*╔═══════════════════════════*\n➢ *"${line}"*\n*╚═══════════════════════════*`)
  },
}
