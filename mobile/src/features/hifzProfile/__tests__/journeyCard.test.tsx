import { fireEvent, render, screen } from "@testing-library/react-native";
import { palette } from "../../../theme/palettes";
import { skyPalette } from "../../orbits/skyPalette";
import { JourneyCard } from "../JourneyCard";

const sky = skyPalette(palette("lapis", false));

it("names Your journey, says how far you have come and opens on press", async () => {
  const onPress = jest.fn();
  await render(
    <JourneyCard
      sky={sky}
      onPress={onPress}
      summary={{ memorized: 12, learning: 0, chapters: {}, juzs: {} }}
    />,
  );
  expect(screen.getByText("Your journey")).toBeTruthy();
  expect(screen.getByText("12 ayat memorized")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("journey-card"));
  expect(onPress).toHaveBeenCalled();
});

it("invites a new learner in before anything is memorized", async () => {
  await render(<JourneyCard sky={sky} onPress={() => {}} />);
  expect(screen.getByText("Every surah, and where you stand")).toBeTruthy();
});
