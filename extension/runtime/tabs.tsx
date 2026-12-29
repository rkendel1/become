/**
 * BECOME's tab bar is iOS's own (`createNativeBottomTabNavigator`, UITabBarController), which React Navigation does not
 * offer on the web. The extension uses React Navigation's JavaScript tab bar with the same screens and options; the
 * tab icons BECOME names as SF Symbols are drawn by expo-symbols, as everywhere else in the app.
 */
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SymbolView } from "./symbols";

type Options = Record<string, unknown> & { tabBarIcon?: (a: { focused: boolean; color: string; size: number }) => unknown };
function translate(options: unknown): unknown {
  if (typeof options === "function") return (a: unknown) => translate((options as (a: unknown) => unknown)(a));
  if (!options || typeof options !== "object") return options;
  const o = options as Options, icon = o.tabBarIcon;
  if (typeof icon !== "function") return o;
  return { ...o, tabBarIcon: (a: { focused: boolean; color: string; size: number }) => {
    const made = icon(a) as { type?: string; name?: string } | ReactNode;
    if (made && typeof made === "object" && "type" in made && made.type === "sfSymbol") return <SymbolView name={(made as { name: string }).name as never} size={a.size} tintColor={a.color} />;
    return made as ReactNode;
  } };
}

export function createNativeBottomTabNavigator() {
  const Tabs = createBottomTabNavigator();
  function Navigator({ screenOptions, children, ...rest }: { screenOptions?: unknown; children?: ReactNode } & Record<string, unknown>) {
    const screens = Children.map(children, (child) => (isValidElement(child) ? cloneElement(child as ReactElement<{ options?: unknown }>, { options: translate((child.props as { options?: unknown }).options) }) : child));
    return <Tabs.Navigator {...(rest as object)} screenOptions={translate(screenOptions) as never}>{screens}</Tabs.Navigator>;
  }
  return { ...Tabs, Navigator };
}
