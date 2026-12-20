"use client";

import { startTransition, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * 入力を残したまま送信する。
 * <form action={...}> だけで送ると、保存に失敗したときも React が入力欄を最初の値に戻してしまうため、
 * onSubmit で受けて自分で送る
 */
export function submitKeepingInput(action: (formData: FormData) => void) {
  return (event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
}

const subscribeNothing = () => () => {};

/**
 * 画面が動き出したか（JavaScript の読み込みが終わったか）。
 * 保存済みの文章が入った textarea は、動き出す前に書き足しても React が元の文章に書き戻してしまう。
 * 動き出すまで readOnly にして、消える文章を書かせないために使う
 */
export function useReady(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

/**
 * 1行の入力欄（input）の状態。ref を入力欄に渡して使う。
 * 画面が動き出す前（JavaScript の読み込み中）に入力された文字は state に入らず、次の描画で消える。
 * そのため、動き出した時点の入力欄の値を state に取り込む
 */
export function useInputState(initial: string) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) setValue(ref.current.value);
  }, []);
  return [value, setValue, ref] as const;
}
