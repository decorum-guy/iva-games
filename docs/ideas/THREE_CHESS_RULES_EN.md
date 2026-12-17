# Three chess rulebooks

## Market

Every capture raises the price of every remaining piece of that type. Waiting can make an enemy pawn worth more than a rook. The other player can collect the higher price first.

Start in the usual position, with both scores at zero. A pawn is worth 1 point, a knight 3, a bishop 3, a rook 5 and a queen 9. On a legal capture, collect the **current price of the victim**, then increase that type’s price by one for both colours. Knights and bishops have separate prices. Scores already earned are final. Castling, promotion itself and moves without a capture pay nothing. A capture-promotion pays for the victim. En passant pays for one pawn.

A player who leads by **at least eight** at the end of their move can win. The opponent gets one full reply. Resolve each move in this order.

1. Complete the move, update scores and prices, then check for mate. A mating reply wins immediately.
2. If the opponent had already claimed a lead and still leads by eight or more, the opponent wins. A smaller margin clears their claim.
3. Check for draws. Stalemate on the move that first reached eight draws the game. With just the kings remaining, allow the last reply to a lead of eight or more. Otherwise two bare kings draw immediately.
4. If the game continues and the player who just moved leads by eight or more, mark their claim. An opponent who overturns your lead and reaches eight themselves must also hold it for one reply.

Use ordinary chess movement and king safety. Repetition compares the usual position, prices, both scores and the pending claim. The score sheet and the board are public. The common rules below cover draws and special moves.

### Market studies

Unlisted squares are empty. Special rights and pending claims are absent unless given.

- White Kg1, Ra4, Bf2. Black Kg8, Rf8, pawn a6. White to play, score 7–3, pawns worth 5 and bishops 3. **Ra4×a6** gives White a 12–3 lead and sets the pawn price to 6. **Rf8×f2** makes it 12–6 and play continues. After **Kg8–h7**, White wins on the score. White can also play **Bf2–g3** first, when **Rf8–f6** defends a6.
- White Kg1, pawns f2, g2 and h2. Black Kh8, Rb2. Black to move with a White lead of nine pending. **Rb2–b1#** wins for Black.
- White Ke1, pawn e5. Black Ke8, pawn d5 just advanced from d7. A pawn costs 4. **e5×d6** en passant scores 4 and sets the price to 5.
- White Kg1, pawn b7. Black Kh8, Ra8. A rook costs 6 and a queen 9. **b7×a8=Q+** pays 6, sets rooks to 7 and keeps queens at 9.
- White Kc4, Black Kh8 and pawn d5. White leads by seven, pawns cost 2. **Kc4×d5** reaches nine and **Kh8–g8** confirms White’s win. Starting with a four-point lead, the same capture makes six and draws immediately.

## Seam

A pawn can open a shortcut between the left and right edges of the board. Both players can use it. Moving a pawn elsewhere can shut a rook out or rescue a king in check.

Start in the usual position with all edges closed. The aim is checkmate. A pawn move **without a capture** connects a and h on its destination rank and closes the old connection. This includes a double push and a non-capturing promotion. All captures, including en passant and capture-promotions, leave the current seam in place. Capturing the pawn that opened it also leaves it in place. Both sides see the current rank.

A rook or queen on the open rank may continue horizontally from h to a or from a to h. Count crossing the edge as one step. Follow a single direction for up to seven squares. Stop at the first blocker, which can be captured if it is an enemy. Either clear route to a destination makes the move legal. The record uses the shorter route, breaking a tie towards increasing file letters. All other pieces and directions keep their ordinary geometry.

Test movement using the seam before the move. Then move the pieces, promote if necessary, relocate the seam when required and check your own king on the resulting board. Opening a seam can give check with a stationary piece. A non-capturing pawn move may close a checking line. Include the seam when testing all three king positions for castling. Rooks retain their usual castling rights only while unmoved and on their original squares. Mate and stalemate consider every legal reply, including changing the seam. The repetition key includes the open rank or the absence of a seam.

### Seam studies

- White Ke1, Ra4, pawn e3. Black Ke8, Ng8, pawn d7. White plays **e3–e4**. After **Ng8–f6**, the rook can go **a4–h4** across the edge with its own pawn blocking the middle. Black can instead close that route immediately with **d7–d6**.
- White Ka4, pawn e2. Black Ke8, Rh4, pawn e4. Rank four is open and White is in check. **e2–e3** moves the seam. The pawn on e4 blocks the ordinary route and White is safe.
- White Ka4, pawn e3. Black Ke8, Rh4, pawn f4. Rank six is open. **e3–e4** would open rank four against White’s king, so the move is illegal.
- White Kg1, pawn a7. Black Kh8, Bb8, Nd8. Rank four is open. **a7–a8=R+** opens rank eight and checks around the edge. **a7×b8=R** keeps rank four open and the knight blocks the rook’s ordinary line.
- White Ke1, Bd1, original Rh1 with kingside castling rights. Black Ke8, Ra1. Rank one is open. The king could cross f1, but castling vacates h1 and exposes g1 to the rook across the seam. Castling is illegal. With the seam closed it is legal.
- White Ke1 and pawn e4, fresh from e2. Black Ke8 and pawn d4. Rank four is open. After **d4×e3** en passant, the white pawn is removed and rank four stays open.

## Impostor

One officer in the opposing army secretly works for you. The opponent can move it and use it to defend their king until you prepare a protected landing square and bring it across.

Use an ordinary starting position. Before White’s first move, each player secretly recruits one of the opposing side’s **four original bishops and knights**. The choice follows that individual piece wherever it moves. A promoted officer is ineligible. In a shared-device game, pass the device with the board covered. Each player sees their own choice. The opponent learns it upon defection or at game end.

On your turn, play an ordinary move or use your surviving recruit once. **Switch its colour and move it as its own type to an empty square guarded by another piece of your colour.** Count protection on the final board. A pawn’s diagonal, a king’s adjacent square and a pinned defender’s geometric attack all count. A bishop needs a clear path. The destination may be attacked by the opponent, provided your own king is safe. Colour change and movement consume one whole turn. From its next turn onwards, the recruit plays as an ordinary piece of your colour.

While hidden, the officer attacks for its visible colour. If it is captured before defection, the right expires privately. An illegal attempt leaves the choice, position and turn intact. Special pawn moves, promotion and castling otherwise work normally. A defection consumes any en passant opportunity and counts as one half-move without a capture or pawn move.

When deciding checkmate or stalemate, include legal defections of the **actual recruit** of the player to move. A defection can remove the checking officer or interpose against a different one. Only the public position and outcome are shown to the opponent. For repetition, include the square of each still-available recruit even if it cannot currently defect. Both original choices can be disclosed after the result.

### Impostor studies

- White Ke1, Be3. Black Kg8, Re8, pawn h6. Black recruited the white bishop. **Be3–g5** changes it to black under the protection of h6. The rook now checks on the e-file and White can play **Ke1–f2**.
- Add a white pawn on g5 to that study and the defection is illegal because the destination is occupied. In a separate copy remove the h6 pawn and leave g5 empty. The bishop now lacks a defender on g5. It remains white on e3 in both cases.
- White Ka1. Black Kc2, Ra8, Nc3. White recruited the c3 knight. The rook checks and the king has no ordinary escape. **Nc3–a2** changes the knight to white and blocks the file under Ka1’s protection. **Nc3–a4** has no defender. Without the right to defect, the initial position is mate.
- White Ke1, pawn h3. Black Kh8, Re8, Ne3. White recruited the knight. The h3 pawn guards g4, but **Ne3–g4** would expose the white king to the e8 rook and is illegal.
- White Kg1, Ra1. Black Kg8, Na5. White recruited the knight. **Ra1×a5** is an ordinary capture. White loses the right to defect and Black sees only the capture until the result.

## Shared board rules

Use an 8×8 board. From White’s side, files a–h run left to right and ranks 1–8 run away from you. White’s back rank is rook, knight, bishop, queen, king, bishop, knight, rook. White pawns start on rank two. Black mirrors this on ranks eight and seven. White moves first.

Rooks move along files and ranks, bishops along diagonals and queens along either, until the first occupied square. Knights jump two squares along one axis and one along the other. Kings move one square. A piece can capture an opposing piece on its destination. Kings stay on the board. Each player must leave their king safe. Check is a geometric attack on the king, including by pinned pieces.

Pawns advance one empty square, or two from their original rank through an empty square. They capture one square diagonally forward. Immediately after an opposing double push, an adjacent pawn can capture the passing pawn by moving diagonally onto the square passed over. Any other reply ends this right. On reaching the last rank, choose a queen, rook, bishop or knight of your colour as part of the same move. A **move without capture** removes no enemy piece. It may still promote or give check.

To castle, the king and the chosen original corner rook must retain their rights and the squares between them must be clear. The king moves from e to g or c and the rook from h to f or a to d. The king has to be safe on its starting square, the transit square with the rook still in its corner, and its final square with the rook in its new position. The rook may be attacked. Queenside castling needs an empty b-file square, which may be attacked. Moving the king loses both rights. Moving or losing an original rook loses that side’s right.

Checkmate wins. Stalemate, two bare kings, the third occurrence of a position, or fifty moves by **each** side without a pawn move or capture draw the game, subject to Market’s lead timing. Count the initial position once. Compare piece colours, types and squares, the side to move, castling rights, any actually legal en passant and the variant-specific rights described above. Players may resign or agree a draw before a result. In the studies, unlisted squares are empty and ordinary special rights are absent unless stated.
