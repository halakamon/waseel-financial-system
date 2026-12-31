import { TextInput, type TextInputProps } from "react-native";
import { colors } from "@/constants/colors";
import { styles } from "./styles";

export function AppInput(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...props}
      style={[{ fontFamily: "Cairo_400Regular" }, styles.input, props.style]}
    />
  );
}
