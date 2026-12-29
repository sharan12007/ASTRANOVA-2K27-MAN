/* ==================================================================
   Syntax Speedway: SAMPLE questions, so the race can be tried out.

   This repository is public, so these answers are public too. They are
   marked `sample` in the database and Race Control refuses to start a
   scored round on them unless the organiser says it is a rehearsal.
   The real questions are never in this repository: they are loaded from
   a file, or written, on /speedway-control and kept only in the database.
   Both scored laps rehearse the same set.
   ================================================================== */

// one for each checkpoint. level: 1 easy, 2 medium, 3 hard. figure: a table as plain text, or an SVG picture.
// clue and wrong (three wrong answers) are for the Crossroads
const LAP = [
  { level: 1, kind: 'output', title: 'PIT BOARD', prompt: 'What does this print?', code_c: `int t = 0;
for (int lap = 1; lap <= 5; lap++) {
  if (lap % 2 == 1) t += lap;
  else t *= 2;
}
printf("%d", t);`, code_py: `t = 0
for lap in range(1, 6):
    if lap % 2 == 1:
        t += lap
    else:
        t *= 2
print(t)`, answers: ['15'], clue: 'Odd laps add their number. Even laps double t.', wrong: ['9', '13', '20'] },

  { level: 1, kind: 'numbers', title: 'PAGE NUMBERS', prompt: 'A book has pages 1 to 50. How many digits are printed for all the page numbers?', answers: ['91', '91 digits'], clue: 'Pages 1 to 9 have one digit.', wrong: ['100', '90', '82'] },

  { level: 2, kind: 'bug', title: 'HALF A SWAP', prompt: 'This code should swap x and y, but it does not. What does it print?', code_c: `int x = 3, y = 8;
x = y;
y = x;
printf("%d %d", x, y);`, code_py: `x, y = 3, 8
x = y
y = x
print(x, y)`, answers: ['8 8'], clue: 'After line 2, where is the old value of x?', wrong: ['8 3', '3 8', '3 3'] },

  { level: 1, kind: 'numbers', title: 'LOW BATTERY', prompt: 'A laptop battery falls from 100% to 70% in 45 minutes. It keeps falling at the same speed. How many minutes from 70% to 0%?', answers: ['105', '105 minutes', '105 min'], clue: '30% takes 45 minutes. How long does 1% take?', wrong: ['90', '150', '115'] },

  { level: 2, kind: 'puzzle', title: 'WHO IS IN FRONT', prompt: `Five cars P, Q, R, S and T cross the line one after another.

Exactly two cars are between P and Q.
R finishes right after S.
T finishes before Q.
P is not first and not last.

Type the order from first to last.`, answers: ['TPSRQ', 'T P S R Q'], clue: 'P and Q are three places apart and P is not at an end. That leaves only two ways.', wrong: ['QTSPR', 'PTSRQ', 'TPRSQ'] },

  { level: 3, kind: 'numbers', title: 'ZEROS AT THE END', prompt: 'Multiply all the numbers from 1 to 100. How many zeros stand at the end of the result?', answers: ['24', '24 zeros'], clue: 'Every zero needs a 2 and a 5. There are more than enough 2s. 25 brings two 5s.', wrong: ['20', '10', '25'] },

  { level: 1, kind: 'puzzle', title: 'FAST FRIENDS', prompt: 'Asha is faster than Binu. Chitra is slower than Binu. Dev is faster than Asha. Who is the second fastest?', answers: ['Asha'], clue: 'Write the four names in a line, fastest first.', wrong: ['Dev', 'Binu', 'Chitra'] },

  { level: 1, kind: 'computer', title: 'TWO LIGHTS ON', prompt: 'A dashboard has five lights that show a binary number from 0 to 31. For how many of these numbers are exactly two lights on?', answers: ['10'], clue: 'Choose the first light, then the second one. Which pairs did you count twice?', wrong: ['8', '12', '20'] },

  { level: 2, kind: 'tech', title: 'WHICH DOOR', prompt: `Every service listens on its own port. Find the right letter for each of these, in this order: 22, 25, 53, 80, 443. Type the five letters.

A  Web page, not encrypted
B  Names to addresses (DNS)
C  Remote login (SSH)
D  Web page, encrypted
E  Sending mail (SMTP)`, answers: ['CEBAD', 'C E B A D', 'C-E-B-A-D'], clue: 'The encrypted web page has the biggest number.', wrong: ['CEBDA', 'ECBAD', 'CBEAD'] },

  { level: 1, kind: 'output', title: 'LITTLE LOOPS', prompt: 'What does this print?', code_c: `int n = 0;
for (int i = 0; i < 3; i++)
  for (int j = 0; j <= i; j++)
    n++;
printf("%d", n);`, code_py: `n = 0
for i in range(3):
    for j in range(i + 1):
        n += 1
print(n)`, answers: ['6'], clue: 'The inner loop runs once, then twice, then three times.', wrong: ['9', '3', '10'] },

  { level: 2, kind: 'network', title: 'SHORTEST PING', prompt: 'Six computers are joined by cables. The number on a cable is the time a message needs, in milliseconds. What is the shortest time from S to F?', figure: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 330" width="640" height="330" font-family="Arial, sans-serif" font-weight="bold"><title>Six computers joined by cables with a time on each cable</title><rect width="640" height="330" rx="18" fill="#fff8e8"/><path d="M55 165L190 60" stroke="#7b5ea7" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M55 165L190 270" stroke="#7b5ea7" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M190 60L190 270" stroke="#7b5ea7" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M190 60L400 60" stroke="#7b5ea7" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M190 270L400 270" stroke="#7b5ea7" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M400 60L400 270" stroke="#7b5ea7" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M400 60L585 165" stroke="#7b5ea7" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M400 270L585 165" stroke="#7b5ea7" stroke-width="6" stroke-linecap="round" fill="none"/><rect x="103" y="96" width="38" height="32" rx="9" fill="#fff8e8"/><text x="122" y="120" font-size="22" fill="#1d0630" text-anchor="middle">3</text><rect x="103" y="202" width="38" height="32" rx="9" fill="#fff8e8"/><text x="122" y="226" font-size="22" fill="#1d0630" text-anchor="middle">8</text><rect x="171" y="149" width="38" height="32" rx="9" fill="#fff8e8"/><text x="190" y="173" font-size="22" fill="#1d0630" text-anchor="middle">4</text><rect x="276" y="44" width="38" height="32" rx="9" fill="#fff8e8"/><text x="295" y="68" font-size="22" fill="#1d0630" text-anchor="middle">9</text><rect x="276" y="254" width="38" height="32" rx="9" fill="#fff8e8"/><text x="295" y="278" font-size="22" fill="#1d0630" text-anchor="middle">3</text><rect x="381" y="149" width="38" height="32" rx="9" fill="#fff8e8"/><text x="400" y="173" font-size="22" fill="#1d0630" text-anchor="middle">1</text><rect x="473" y="96" width="38" height="32" rx="9" fill="#fff8e8"/><text x="492" y="120" font-size="22" fill="#1d0630" text-anchor="middle">7</text><rect x="473" y="202" width="38" height="32" rx="9" fill="#fff8e8"/><text x="492" y="226" font-size="22" fill="#1d0630" text-anchor="middle">9</text><circle cx="55" cy="165" r="27" fill="#ff5d7d" stroke="#1d0630" stroke-width="5"/><text x="55" y="174" font-size="26" fill="#1d0630" text-anchor="middle">S</text><circle cx="190" cy="60" r="27" fill="#ffcb3d" stroke="#1d0630" stroke-width="5"/><text x="190" y="69" font-size="26" fill="#1d0630" text-anchor="middle">A</text><circle cx="190" cy="270" r="27" fill="#ffcb3d" stroke="#1d0630" stroke-width="5"/><text x="190" y="279" font-size="26" fill="#1d0630" text-anchor="middle">B</text><circle cx="400" cy="60" r="27" fill="#ffcb3d" stroke="#1d0630" stroke-width="5"/><text x="400" y="69" font-size="26" fill="#1d0630" text-anchor="middle">C</text><circle cx="400" cy="270" r="27" fill="#ffcb3d" stroke="#1d0630" stroke-width="5"/><text x="400" y="279" font-size="26" fill="#1d0630" text-anchor="middle">D</text><circle cx="585" cy="165" r="27" fill="#ff5d7d" stroke="#1d0630" stroke-width="5"/><text x="585" y="174" font-size="26" fill="#1d0630" text-anchor="middle">F</text></svg>', answers: ['18', '18 ms', '18ms'], clue: 'Write the best known time beside every computer, starting at S.', wrong: ['19', '21', '20'] },

  { level: 3, kind: 'bug', title: 'ALMOST PRIME', prompt: 'This prime test has a bug, so it calls some numbers prime that are not. Test every n from 2 to 100 and add up the numbers it gets wrong. What is the sum?', code_c: `int prime = 1;
for (int i = 2; i * i < n; i++)
  if (n % i == 0)
    prime = 0;
printf("%d", prime);`, code_py: `prime = 1
i = 2
while i * i < n:
    if n % i == 0:
        prime = 0
    i += 1
print(prime)`, answers: ['87'], clue: 'Which numbers have no divisor below their square root, but are not prime?', wrong: ['83', '38', '100'] },

  { level: 1, kind: 'tech', title: 'SHORT CUTS', prompt: `Find the right letter for each of these, in this order: Ctrl+C, Ctrl+V, Ctrl+Z, Ctrl+S, Ctrl+F. Type the five letters.

A  Save
B  Undo
C  Find
D  Copy
E  Paste`, answers: ['DEBAC', 'D E B A C', 'D-E-B-A-C'], clue: 'S and F are the first letters of what they do.', wrong: ['DEABC', 'EDBAC', 'DEBCA'] },

  { level: 1, kind: 'network', title: 'THREE LINKS', prompt: 'A message goes over 3 links, one after another. Each link takes 20 ms. Each of the 2 routers between them holds it for 5 ms. How many ms does the whole way take?', answers: ['70', '70 ms', '70ms'], clue: 'There are fewer routers than links.', wrong: ['60', '75', '65'] },

  { level: 2, kind: 'numbers', title: 'TWO PRINTERS', prompt: 'One printer needs 3 hours for all the programmes. Another needs 6 hours. How many minutes do both need together?', answers: ['120', '120 minutes', '120 min', '2 hours'], clue: 'How much of the work does each printer do in one hour?', wrong: ['270', '90', '150'] },

  { level: 1, kind: 'picture', title: 'SAIL AWAY', prompt: 'How many triangles of any size are in this picture?', figure: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 325" width="640" height="325" font-family="Arial, sans-serif" font-weight="bold"><title>A big triangle cut by three lines from the top and one line across</title><rect width="640" height="325" rx="18" fill="#fff8e8"/><path d="M320 25L60 300L580 300Z" fill="#ffe08a"/><path d="M320 25L60 300" stroke="#1d0630" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M320 25L190 300" stroke="#1d0630" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M320 25L320 300" stroke="#1d0630" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M320 25L450 300" stroke="#1d0630" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M320 25L580 300" stroke="#1d0630" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M60 300L580 300" stroke="#1d0630" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M169.20000000000002 184.5L470.79999999999995 184.5" stroke="#1d0630" stroke-width="5" stroke-linecap="round" fill="none"/></svg>', answers: ['20', '20 triangles'], clue: 'Every triangle has its top at the top. Choose two sides and one floor.', wrong: ['8', '14', '16'] },

  { level: 2, kind: 'logic', title: 'GARAGE DOORS', prompt: 'This is far too slow to run. What does it print at the end?', code_c: `long long N = 10000000000LL, open = 0;
for (long long door = 1; door <= N; door++) {
  int turns = 0;
  for (long long k = 1; k <= door; k++)
    if (door % k == 0) turns++;
  if (turns % 2 == 1) open++;
}
printf("%lld", open);`, code_py: `N, opened = 10000000000, 0
for door in range(1, N + 1):
    turns = 0
    for k in range(1, door + 1):
        if door % k == 0:
            turns += 1
    if turns % 2 == 1:
        opened += 1
print(opened)`, answers: ['100000'], clue: 'Try the first 20 doors. Which ones have an odd number of divisors?', wrong: ['50000', '10000', '1000000'] },

  { level: 3, kind: 'output', title: 'THERE AND BACK', prompt: 'What does this print?', code_c: `int f(int n) {
  if (n > 100) return n - 10;
  return f(f(n + 11));
}

int t = 0;
for (int i = 1; i <= 100; i++)
  t += f(i);
printf("%d", t);`, code_py: `def f(n):
    if n > 100:
        return n - 10
    return f(f(n + 11))

t = 0
for i in range(1, 101):
    t += f(i)
print(t)`, answers: ['9100'], clue: 'Work out f(100), then f(99). What do you notice?', wrong: ['5050', '9000', '9191'] },

  { level: 1, kind: 'computer', title: 'FIFTY CARS', prompt: '50 cars each need a different binary number, all with the same number of bits. What is the smallest number of bits?', answers: ['6', '6 bits'], clue: '5 bits give 32 different numbers.', wrong: ['5', '7', '50'] },

  { level: 1, kind: 'ai', title: 'ROBOT EYE', prompt: 'A model sorts 200 photos. It is right on 80% of the 50 cat photos and on 90% of the 150 dog photos. On what percentage of all 200 photos is it right?', answers: ['87.5', '87.5%', '87.5 %', '87.5 percent'], clue: 'Count the photos that are right in both groups first.', wrong: ['82.5', '85', '90'] },

  { level: 2, kind: 'computer', title: 'SEVEN AND A HALF', prompt: 'Hexadecimal numbers use the digits 0 to 9 and then A to F. What is 7C as a normal decimal number?', answers: ['124'], clue: 'The first digit counts sixteens. C is 12.', wrong: ['84', '712', '119'] },

  { level: 1, kind: 'bug', title: 'STOPS TOO SOON', prompt: 'This code should add the numbers from 1 to 5, but it prints 10. Which number must stand in line 2 in place of 5?', code_c: `int t = 0;
for (int i = 1; i < 5; i++)
  t += i;
printf("%d", t);`, code_py: `t = 0
for i in range(1, 5):
    t += i
print(t)`, answers: ['6'], clue: 'Which is the last number that the loop really adds?', wrong: ['4', '7', '15'] },

  { level: 2, kind: 'data', title: 'ABOVE AVERAGE', prompt: 'What number does the query give?', figure: `drivers
name    points
Asha    10
Binu    20
Chitra  60
Dev     NULL
Esha    30
Farid   40

SELECT COUNT(*) FROM drivers
WHERE points >
  (SELECT AVG(points)
   FROM drivers);`, answers: ['2'], clue: 'AVG leaves NULL out, so divide by 5 and not by 6.', wrong: ['1', '3', '4'] },

  { level: 3, kind: 'logic', title: 'REVERSE GEAR', prompt: 'n is from 0 to 255 and this prints 200. Only one n works. Which one? The ^ sign is XOR.', code_c: `int n = ?;
for (int i = 0; i < 3; i++) {
  n = (n * 5 + 1) % 256;
  n = n ^ 60;
}
printf("%d", n);`, code_py: `n = ?
for i in range(3):
    n = (n * 5 + 1) % 256
    n = n ^ 60
print(n)`, answers: ['57'], clue: 'Go backwards. To undo times 5, find a number that gives 1 when it is multiplied by 5 modulo 256.', wrong: ['75', '121', '185'] },

  { level: 1, kind: 'numbers', title: 'FAIR SHARE', prompt: '1500 rupees are shared in the ratio 3 to 2. How many rupees is the bigger share?', answers: ['900', '900 rupees', 'rs 900', '₹900'], clue: '3 parts and 2 parts are 5 parts.', wrong: ['600', '1000', '750'] },

  { level: 1, kind: 'ai', title: 'CUT INTO TOKENS', prompt: 'An AI model cuts text into tokens of 4 letters. How many tokens is a text of 2000 letters?', answers: ['500', '500 tokens'], clue: 'How many times does 4 fit into 2000?', wrong: ['8000', '400', '250'] },

  { level: 2, kind: 'bug', title: 'SILVER MEDAL', prompt: 'This should find the second biggest number, but it forgets a case. a holds 1, 2, 3, 4, 5 in some order. There are 120 orders. For how many of them is the answer wrong?', code_c: `int first = 0, second = 0;
for (int i = 0; i < 5; i++)
  if (a[i] > first) {
    second = first;
    first = a[i];
  }
printf("%d", second);`, code_py: `first, second = 0, 0
for x in a:
    if x > first:
        second = first
        first = x
print(second)`, answers: ['60'], clue: 'It is right only if 4 comes before 5.', wrong: ['24', '48', '96'] },

  { level: 1, kind: 'data', title: 'DIFFERENT CARS', prompt: 'What number does the query give?', figure: `laps
car    driver
red    Asha
blue   Binu
red    Chitra
green  Asha
blue   Asha

SELECT COUNT(DISTINCT car)
FROM laps;`, answers: ['3'], clue: 'DISTINCT counts every car only once.', wrong: ['5', '2', '4'] },

  { level: 2, kind: 'output', title: 'TYRE SWAP', prompt: 'What does this print? Put one space between the numbers.', code_c: `int a[] = {3, 5, 1, 0, 4, 2};
for (int i = 0; i < 6; i++) {
  int j = a[i];
  a[i] = a[j];
  a[j] = i;
}
for (int i = 0; i < 6; i++)
  printf("%d ", a[i]);`, code_py: `a = [3, 5, 1, 0, 4, 2]
for i in range(6):
    j = a[i]
    a[i] = a[j]
    a[j] = i
print(*a)`, answers: ['3 5 2 0 4 2'], clue: 'Write the list again after each of the six rounds, and use the new list.', wrong: ['3 5 1 0 4 2', '0 1 2 3 4 5', '3 2 5 0 4 1'] },

  { level: 3, kind: 'picture', title: 'ROADWORKS', prompt: 'Drive from S to F. Every move goes one square right or one square down. Black squares are blocked. How many different routes are there?', figure: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320" font-family="Arial, sans-serif" font-weight="bold"><title>A map of 5 by 5 squares with black blocked squares</title><rect width="320" height="320" rx="18" fill="#fff8e8"/><rect x="20" y="20" width="56" height="56" fill="#4ff0a0" stroke="#1d0630" stroke-width="3"/><text x="48.0" y="57.0" font-size="26" fill="#1d0630" text-anchor="middle">S</text><rect x="76" y="20" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="132" y="20" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="188" y="20" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="244" y="20" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="20" y="76" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="76" y="76" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="132" y="76" width="56" height="56" fill="#1d0630" stroke="#1d0630" stroke-width="3"/><rect x="188" y="76" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="244" y="76" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="20" y="132" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="76" y="132" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="132" y="132" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="188" y="132" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="244" y="132" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="20" y="188" width="56" height="56" fill="#1d0630" stroke="#1d0630" stroke-width="3"/><rect x="76" y="188" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="132" y="188" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="188" y="188" width="56" height="56" fill="#1d0630" stroke="#1d0630" stroke-width="3"/><rect x="244" y="188" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="20" y="244" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="76" y="244" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="132" y="244" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="188" y="244" width="56" height="56" fill="#ffffff" stroke="#1d0630" stroke-width="3"/><rect x="244" y="244" width="56" height="56" fill="#ff5d7d" stroke="#1d0630" stroke-width="3"/><text x="272.0" y="281.0" font-size="26" fill="#1d0630" text-anchor="middle">F</text></svg>', answers: ['15', '15 routes'], clue: 'Write in each white square the sum of the square above and the square to the left.', wrong: ['13', '18', '21'] }
];

// easy questions for the Detour, in the order a team gets them
const DETOURS = [
  { level: 1, kind: 'numbers', title: 'SPINNING WHEEL', prompt: 'A wheel turns 12 times in 3 seconds. How many times does it turn in one minute?', answers: ['240'] },

  { level: 1, kind: 'computer', title: 'FOUR BITS', prompt: 'Which number is 1101 in binary?', answers: ['13'] },

  { level: 1, kind: 'output', title: 'THREE TIMES', prompt: 'What does this print?', code_c: `int x = 3;
for (int i = 0; i < 3; i++)
  x = x * 2 - 1;
printf("%d", x);`, code_py: `x = 3
for i in range(3):
    x = x * 2 - 1
print(x)`, answers: ['17'] },

  { level: 1, kind: 'puzzle', title: 'THREE DAYS AGO', prompt: 'Tomorrow is Sunday. Which day was it three days ago?', answers: ['Wednesday', 'wed'] },

  { level: 1, kind: 'network', title: 'TWO SWITCHES', prompt: 'Two switches are joined by one cable. Each switch also has 5 computers, each on its own cable. How many cables are there?', answers: ['11', '11 cables'] },

  { level: 1, kind: 'ai', title: 'EVERYTHING IS A CAT', prompt: 'A lazy model calls every picture a cat. It gets 60 pictures of cats and 20 of dogs. What percentage does it get right?', answers: ['75', '75%', '75 %', '75 percent'] },

  { level: 1, kind: 'data', title: 'OVER NINETEEN', prompt: 'What number does the query give?', figure: `drivers
name    age
Asha    19
Binu    21
Chitra  18
Dev     20
Esha    22

SELECT COUNT(*) FROM drivers
WHERE age > 19;`, answers: ['3'] },

  { level: 1, kind: 'picture', title: 'LAMP SUM', prompt: 'Add up the numbers under the lamps that are on. What is the sum?', figure: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 190" width="640" height="190" font-family="Arial, sans-serif" font-weight="bold"><title>Eight lamps with the numbers 128, 64, 32, 16, 8, 4, 2 and 1. On, off, on, off, off, on, off, on</title><rect width="640" height="190" rx="18" fill="#fff8e8"/><circle cx="50" cy="70" r="28" fill="#ffe45c" stroke="#1d0630" stroke-width="5"/><text x="50" y="145" font-size="24" fill="#1d0630" text-anchor="middle">128</text><circle cx="127" cy="70" r="28" fill="#4b4260" stroke="#1d0630" stroke-width="5"/><text x="127" y="145" font-size="24" fill="#1d0630" text-anchor="middle">64</text><circle cx="204" cy="70" r="28" fill="#ffe45c" stroke="#1d0630" stroke-width="5"/><text x="204" y="145" font-size="24" fill="#1d0630" text-anchor="middle">32</text><circle cx="281" cy="70" r="28" fill="#4b4260" stroke="#1d0630" stroke-width="5"/><text x="281" y="145" font-size="24" fill="#1d0630" text-anchor="middle">16</text><circle cx="358" cy="70" r="28" fill="#4b4260" stroke="#1d0630" stroke-width="5"/><text x="358" y="145" font-size="24" fill="#1d0630" text-anchor="middle">8</text><circle cx="435" cy="70" r="28" fill="#ffe45c" stroke="#1d0630" stroke-width="5"/><text x="435" y="145" font-size="24" fill="#1d0630" text-anchor="middle">4</text><circle cx="512" cy="70" r="28" fill="#4b4260" stroke="#1d0630" stroke-width="5"/><text x="512" y="145" font-size="24" fill="#1d0630" text-anchor="middle">2</text><circle cx="589" cy="70" r="28" fill="#ffe45c" stroke="#1d0630" stroke-width="5"/><text x="589" y="145" font-size="24" fill="#1d0630" text-anchor="middle">1</text></svg>', answers: ['165'] }
];

const lap = (round_no, list, detour) => list.map((q, i) => ({ round_no, slot: i + 1, detour, ...q }));

module.exports = [
  ...lap(0, [
    { level: 1, kind: 'output', title: 'WARM-UP', prompt: 'What does this print?', code_c: `int fuel = 3;
fuel = fuel * 2 + 1;
printf("%d", fuel);`, code_py: `fuel = 3
fuel = fuel * 2 + 1
print(fuel)`, answers: ['7'], clue: 'First multiply, then add.', wrong: ['6', '8', '9'] }
  ], false),
  ...lap(0, [
    { level: 1, kind: 'numbers', title: 'TWO DOZEN', prompt: 'What is two dozen minus 5?', answers: ['19'] }
  ], true),
  ...[1, 2].flatMap(round => [...lap(round, LAP, false), ...lap(round, DETOURS, true)])
];
