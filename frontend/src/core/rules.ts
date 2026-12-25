// Fewest past runs that give odds.
export const MIN_RUNS = 10
// Weight of the parent rate, in runs, that small samples are pulled toward.
export const SHRINK_M = 50
// Similar trains leave at most this many minutes earlier or later.
export const NEAR_MIN = 120
// A change is missed when the first train is later than the change time minus this.
export const CHANGE_MARGIN_MIN = 2
// Shortest and longest change that gets similar-train odds. Below 10 minutes they were often far too high (docs/odds.md).
export const CHANGE_MIN = 10
export const CHANGE_MAX = 60
// From this chance of 20+ min late on, Kurt says to book a train; below it he only calls it the best bet.
export const PICK_MIN_P20 = 0.30
// Arrive by: Kurt first names a train that is in time even this late, then settles for the second.
export const ARRIVE_SPARE_MIN = [60, 20]
// The train to ride instead leaves at most this long after the booked one.
export const SWITCH_WINDOW_MIN = 120
// ... and arrives at most this much later.
export const SWITCH_LATER_MIN = 20
