import 'dart:math';

import 'package:flutter/material.dart';

/// A simple grown-up check before leaving child mode or opening external links,
/// following app-store kids-category guidance. Not a security feature.
Future<bool> showParentGate(BuildContext context, {Random? random}) async {
  final rng = random ?? Random();
  final a = 6 + rng.nextInt(9);
  final b = 6 + rng.nextInt(9);
  final result = await showDialog<bool>(
    context: context,
    builder: (_) => ParentGateDialog(a: a, b: b),
  );
  return result ?? false;
}

class ParentGateDialog extends StatefulWidget {
  const ParentGateDialog({required this.a, required this.b, super.key});
  final int a;
  final int b;

  @override
  State<ParentGateDialog> createState() => _ParentGateDialogState();
}

class _ParentGateDialogState extends State<ParentGateDialog> {
  final _controller = TextEditingController();
  bool _wrong = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _check() {
    if (int.tryParse(_controller.text.trim()) == widget.a + widget.b) {
      Navigator.of(context).pop(true);
    } else {
      setState(() => _wrong = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('For parents'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('What is ${widget.a} + ${widget.b}?'),
          TextField(
            key: const Key('parentGateAnswer'),
            controller: _controller,
            autofocus: true,
            keyboardType: TextInputType.number,
            onSubmitted: (_) => _check(),
            decoration: InputDecoration(errorText: _wrong ? 'Please try again' : null),
          ),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
        FilledButton(onPressed: _check, child: const Text('Continue')),
      ],
    );
  }
}
