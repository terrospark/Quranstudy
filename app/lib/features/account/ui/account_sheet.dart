import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Account items behind the profile button.
Future<void> showAccountSheet(BuildContext context) async {
  final router = GoRouter.of(context);
  await showModalBottomSheet<void>(
    context: context,
    // Root navigator so the sheet covers the floating tab bar.
    useRootNavigator: true,
    backgroundColor: context.jariya.surface,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (sheetContext) {
      Widget item(IconData icon, String title, String path) => ListTile(
        minTileHeight: 56,
        leading: Icon(icon, color: context.jariya.soft),
        title: Text(
          title,
          style: TextStyle(
            fontFamily: NoorFonts.inter,
            fontWeight: FontWeight.w500,
            fontSize: 16,
            color: context.jariya.ink,
          ),
        ),
        onTap: () {
          Navigator.of(sheetContext).pop();
          unawaited(router.push(path));
        },
      );
      return SafeArea(
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              item(Icons.people_outline, 'Profiles', '/profiles'),
              item(Icons.settings_outlined, 'Settings', '/account/settings'),
              item(Icons.volunteer_activism_outlined, 'Support Jariya', '/account/support'),
              item(Icons.privacy_tip_outlined, 'Privacy policy', '/account/privacy'),
              item(Icons.info_outline, 'About & credits', '/account/about'),
            ],
          ),
        ),
      );
    },
  );
}
