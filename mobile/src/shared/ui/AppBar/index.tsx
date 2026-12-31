import { Text, View } from "react-native";
import { styles } from "./styles";

export function AppBar({ title }: { title: string }) {
  return (
    <View style={styles.bar}>
      <Text style={[styles.title, { fontFamily: "Cairo_700Bold" }]}>
        {title}
      </Text>
    </View>
  );
}
