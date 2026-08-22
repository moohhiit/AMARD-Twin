/** Returns inspection recommendations for trains with high component wear. */
export function checkTrains(
  trains: { train_id: string; wear_level: number }[],
): { train_id: string; wear_level: number; message: string }[] {
  return trains
    .filter((train) => train.wear_level > 70)
    .map((train) => ({
      train_id: train.train_id,
      wear_level: train.wear_level,
      message: "Wear level above threshold — inspect soon",
    }));
}
