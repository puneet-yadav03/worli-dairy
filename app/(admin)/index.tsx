import { Redirect } from 'expo-router';
import React from 'react';

export default function AdminIndexRedirect() {
  return <Redirect href="/(admin)/dashboard" />;
}
