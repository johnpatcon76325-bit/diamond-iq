import type { DailyQuote } from '../types/domain';

export interface QuoteSeed {
  text: string;
  author: string;
}

export const QUOTE_BANK: QuoteSeed[] = [
  // Marcus Aurelius — Meditations
  { text: 'You have power over your mind—not outside events. Realize this, and you will find strength.', author: 'Marcus Aurelius · Meditations' },
  { text: 'The impediment to action advances action. What stands in the way becomes the way.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Waste no more time arguing about what a good man should be. Be one.', author: 'Marcus Aurelius · Meditations' },
  { text: 'At dawn, when you have trouble getting out of bed, tell yourself: I have to go to work—as a human being.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Concentrate every minute like a Roman—like a man—on doing what is in front of you with precise and genuine seriousness.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Very little is needed to make a happy life; it is all within yourself, in your way of thinking.', author: 'Marcus Aurelius · Meditations' },
  { text: 'If it is not right, do not do it; if it is not true, do not say it.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Never let the future disturb you. You will meet it, if you have to, with the same weapons of reason which today arm you against the present.', author: 'Marcus Aurelius · Meditations' },
  { text: 'The soul becomes dyed with the color of its thoughts.', author: 'Marcus Aurelius · Meditations' },
  { text: 'How much more grievous are the consequences of anger than the causes of it.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Be like the rocky headland on which the waves constantly break. It stands firm, and round it the seething waters are laid to rest.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Do every act of your life as though it were the very last act of your life.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Dwell on the beauty of life. Watch the stars, and see yourself running with them.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Reject your sense of injury and the injury itself disappears.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Objective judgment, now, at this very moment. Unselfish action, now, at this very moment.', author: 'Marcus Aurelius · Meditations' },

  // Miyamoto Musashi — The Book of Five Rings & Dokkōdō
  { text: 'There is nothing outside of yourself that can ever enable you to get better, stronger, richer, quicker, or smarter. Everything is within.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Today is victory over yourself of yesterday; tomorrow is your victory over lesser men.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'You must understand that there is more than one path to the top of the mountain.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Step by step walk the thousand-mile road.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Perceive that which cannot be seen with the eye.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Do nothing that is of no use.', author: 'Miyamoto Musashi · Dokkōdō' },
  { text: 'Get beyond love and grief: exist for the good of Man.', author: 'Miyamoto Musashi · Dokkōdō' },
  { text: 'In battle, if you make your opponent flinch, you have already won.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'If you know the Way broadly, you will see it in everything.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Think lightly of yourself and deeply of the world.', author: 'Miyamoto Musashi · Dokkōdō' },
  { text: 'It is difficult to understand the universe if you only study one planet.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Do not regret what you have done. Learn from it and move forward with a clear spirit.', author: 'Miyamoto Musashi · Dokkōdō' },
  { text: 'Become acquainted with every art; know the ways of all professions.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'From one thing, know ten thousand things.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Fix your spirit firmly; never let your posture or calm be shaken in the midst of chaos.', author: 'Miyamoto Musashi · The Book of Five Rings' },

  // Alexander the Great
  { text: 'There is nothing impossible to him who will try.', author: 'Alexander the Great' },
  { text: 'Remember, upon the conduct of each depends the fate of all.', author: 'Alexander the Great' },
  { text: 'I am not afraid of an army of lions led by a sheep; I am afraid of an army of sheep led by a lion.', author: 'Alexander the Great' },
  { text: 'Through every generation of the human race there has been a constant war, a war with fear. Those who have the courage to conquer it are made free.', author: 'Alexander the Great' },
  { text: 'In the end, when it is over, all that matters is what you have done.', author: 'Alexander the Great' },
  { text: 'Toil and risk are the price of glory, but it is a lovely thing to live with courage.', author: 'Alexander the Great' },

  // Julius Caesar
  { text: 'Experience is the teacher of all things.', author: 'Julius Caesar · Commentarii de Bello Civili' },
  { text: 'Cowards die many times before their actual deaths; the valiant never taste of death but once.', author: 'Julius Caesar' },
  { text: 'Fortune, which has a great deal of power in other matters, can bring about great changes in a situation through very slight forces.', author: 'Julius Caesar' },
  { text: 'In war, events of importance are the result of trivial causes.', author: 'Julius Caesar · Gallic Wars' },
  { text: 'It is easier to find men who will volunteer to die than to find those who are willing to endure pain with patience.', author: 'Julius Caesar' },
  { text: 'The die is cast—commit fully once the decision is made.', author: 'Julius Caesar · Crossing the Rubicon' },

  // Genghis Khan
  { text: 'If you are afraid—do not do it. If you are doing it—do not be afraid.', author: 'Genghis Khan' },
  { text: 'A leader can never be happy until his people are happy.', author: 'Genghis Khan' },
  { text: 'Even when a friend does something you do not like, he continues to be your friend—loyalty holds an army together.', author: 'Genghis Khan' },
  { text: 'Conquering the world on horseback is easy; it is dismounting and governing that is hard.', author: 'Genghis Khan' },
  { text: 'An action committed in anger is an action doomed to failure.', author: 'Genghis Khan' },
  { text: 'Strength is forged through hardship; a disciplined mind turns harsh terrain into an advantage.', author: 'Genghis Khan' },

  // Sun Tzu, Seneca, Epictetus, Hannibal & Great Commanders
  { text: 'Victorious warriors win first and then go to war, while defeated warriors go to war first and then seek to win.', author: 'Sun Tzu · The Art of War' },
  { text: 'In the midst of chaos, there is also opportunity.', author: 'Sun Tzu · The Art of War' },
  { text: 'Know yourself and you will win all battles.', author: 'Sun Tzu · The Art of War' },
  { text: 'We will either find a way, or make one.', author: 'Hannibal Barca' },
  { text: 'We suffer more often in imagination than in reality.', author: 'Seneca · Letters from a Stoic' },
  { text: 'Difficulties strengthen the mind, as labor does the body.', author: 'Seneca · Letters from a Stoic' },
  { text: 'Luck is what happens when preparation meets opportunity.', author: 'Seneca' },
  { text: 'First say to yourself what you would be; and then do what you have to do.', author: 'Epictetus · Discourses' },
  { text: 'No man is free who is not master of himself.', author: 'Epictetus · Discourses' },
  { text: 'It is not what happens to you, but how you react to it that matters.', author: 'Epictetus · Enchiridion' },
  { text: 'Victory belongs to the most persevering.', author: 'Napoleon Bonaparte' },
  { text: 'Accept the challenges so that you can feel the exhilaration of victory.', author: 'Gen. George S. Patton' },
];

export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMorningQuoteForDate(
  dateKey: string,
  customQuotes: Record<string, DailyQuote> = {}
): DailyQuote {
  const custom = customQuotes[dateKey];
  if (custom && custom.text.trim().length > 0) {
    return custom;
  }
  const dayHash = dateKey
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const seed = QUOTE_BANK[dayHash % QUOTE_BANK.length];
  return {
    dateKey,
    text: seed.text,
    author: seed.author,
    customByCoach: false,
    updatedAt: `${dateKey}T07:00:00.000Z`,
  };
}
